import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI } from '@google/genai';
import {
  buildClearCookie,
  buildSessionCookie,
  extractAuthToken,
  generateSalt,
  hashPin,
  normalizeUsername,
  randomToken,
  sha256Hex,
  signSessionToken,
  verifyPin,
  verifySessionToken,
  type SessionPayload,
} from './server/crypto.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Read from environment secrets; dev fallback matches user's configured passcode in local preview only.
const AUTH_SECRET = process.env.AUTH_SECRET || 'local-dev-speakup-hmac-secret-change-on-cloudflare';
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || 'Prithiv1705';
const DEFAULT_TEXT_MODEL = process.env.TEXT_MODEL || 'gemini-helium';
const DEFAULT_FAST_MODEL = process.env.FAST_MODEL || 'gemini-3.5-flash-lite';

// --- Persistent SQLite DB (identical schema to Cloudflare D1) ---
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'speakup.sqlite');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
const schemaSql = fs.readFileSync(path.resolve(process.cwd(), 'schema.sql'), 'utf-8');
db.exec(schemaSql);

// Simple in-memory per-user rate limit for Gemini proxy
const rateHits = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxPerMin = 40): boolean {
  const now = Date.now();
  const cur = rateHits.get(key);
  if (!cur || cur.resetAt < now) {
    rateHits.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (cur.count >= maxPerMin) return false;
  cur.count += 1;
  return true;
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function stripFences(raw: string): string {
  let s = raw.trim();
  if (s.startsWith('```')) s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return s.trim();
}

async function withRetry<T>(fn: () => Promise<T>, maxTries = 3): Promise<T> {
  const delays = [1000, 2000, 4000];
  let lastErr: unknown;
  for (let i = 0; i < maxTries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = String((err as { message?: string })?.message || err);
      const status = (err as { status?: number })?.status;
      const retryable = status === 429 || status === 503 || msg.includes('429') || msg.includes('503');
      if (!retryable || i === maxTries - 1) throw err;
      await new Promise((r) => setTimeout(r, delays[i] ?? 2000));
    }
  }
  throw lastErr;
}

async function parseJsonSafe(raw: string, model: string): Promise<Record<string, unknown>> {
  const clean = stripFences(raw);
  try {
    return JSON.parse(clean);
  } catch {
    const a = clean.indexOf('{');
    const b = clean.lastIndexOf('}');
    if (a !== -1 && b > a) {
      try { return JSON.parse(clean.slice(a, b + 1)); } catch { /* repair below */ }
    }
    const ai = getGeminiClient();
    const fix = await ai.interactions.create({
      model,
      system_instruction: 'Return strictly valid JSON only. No fences, no commentary.',
      input: clean.slice(0, 6000),
      response_format: { type: 'text', mime_type: 'application/json' },
      store: false,
    });
    return JSON.parse(stripFences(fix.output_text || '{}'));
  }
}

function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function safeJsonParse<T>(str: unknown, fallback: T): T {
  if (typeof str !== 'string' || !str) return fallback;
  try { return JSON.parse(str) as T; } catch { return fallback; }
}

async function getSession(req: Request): Promise<SessionPayload | null> {
  const rawToken = extractAuthToken(req.headers.authorization, req.headers.cookie);
  if (!rawToken) return null;
  const payload = await verifySessionToken(rawToken, AUTH_SECRET);
  if (!payload) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = db.prepare('SELECT user_id, role, expires_at FROM sessions_auth WHERE token_hash = ?').get(tokenHash) as
    | { user_id: string; role: string; expires_at: number }
    | undefined;
  if (!row || row.expires_at < Date.now()) return null;
  return { ...payload, role: row.role === 'admin' ? 'admin' : 'student' };
}

function mapUserRow(u: Record<string, unknown>) {
  const badges = db.prepare('SELECT badge_id, earned_at FROM badges WHERE user_id = ?').all(String(u.id)) as Array<{
    badge_id: string;
    earned_at: string;
  }>;
  return {
    id: String(u.id),
    usernameKey: String(u.username_key),
    displayName: String(u.display_name),
    role: String(u.role) as 'student' | 'admin',
    level: String(u.level) as 'junior' | 'school' | 'college',
    goal: String(u.goal),
    buddyId: String(u.buddy_id),
    weeklyGoal: Number(u.weekly_goal) || 3,
    xp: Number(u.xp) || 0,
    levelNumber: Number(u.level_number) || 1,
    streak: Number(u.streak) || 0,
    streakFreeze: Boolean(u.streak_freeze),
    lastActiveDate: String(u.last_active_date || ''),
    activeDates: safeJsonParse<string[]>(u.active_dates_json, []),
    lastPracticeAt: String(u.last_practice_at || ''),
    onboardingDone: Boolean(u.onboarding_done),
    badges: badges.map((b) => b.badge_id),
    createdAt: String(u.created_at),
  };
}

function mapReportRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    interviewId: String(r.interview_id),
    userId: String(r.user_id),
    userName: String(r.user_name),
    level: String(r.level),
    goal: String(r.goal),
    topicType: String(r.topic_type),
    subject: String(r.subject || ''),
    overallScore: Number(r.overall_score) || 0,
    scores: safeJsonParse(r.scores_json, {}),
    mistakes: safeJsonParse(r.mistakes_json, []),
    fillerWords: safeJsonParse(r.filler_words_json, {}),
    wpm: Number(r.wpm) || 0,
    pauses: Number(r.pauses) || 0,
    avgAnswerWords: Number(r.avg_answer_words) || 0,
    vocabVariety: Number(r.vocab_variety) || 0,
    strengths: safeJsonParse(r.strengths_json, []),
    weaknesses: safeJsonParse(r.weaknesses_json, []),
    tips: safeJsonParse(r.tips_json, []),
    modelAnswers: safeJsonParse(r.model_answers_json, []),
    coachSummary: String(r.coach_summary || ''),
    webCoachAdvice: String(r.web_coach_advice || ''),
    webCoachSources: safeJsonParse(r.web_coach_sources_json, []),
    nextPractice: safeJsonParse(r.next_practice_json, []),
    sharedWithTeacher: Boolean(r.shared_with_teacher),
    previousScore: r.previous_score === null || r.previous_score === undefined ? undefined : Number(r.previous_score),
    createdAt: String(r.created_at),
  };
}

function mapQuizRow(q: Record<string, unknown>) {
  return {
    id: String(q.id),
    title: String(q.title),
    level: String(q.level),
    topic: String(q.topic),
    dueDate: String(q.due_date || ''),
    audienceType: String(q.audience_type),
    assignedStudentIds: safeJsonParse<string[]>(q.assigned_ids_json, []),
    questions: safeJsonParse(q.questions_json, []),
    status: String(q.status),
    createdAt: String(q.created_at),
    updatedAt: String(q.updated_at),
  };
}

function getSettingsMap(): Record<string, unknown> {
  const row = db.prepare('SELECT value_json FROM settings WHERE key = ?').get('app_settings') as { value_json: string } | undefined;
  return {
    enableCamera: true,
    defaultQuestionCount: 5,
    textModel: DEFAULT_TEXT_MODEL,
    fastModel: DEFAULT_FAST_MODEL,
    customBuddies: [],
    ...safeJsonParse<Record<string, unknown>>(row?.value_json, {}),
  };
}

function applyStreakAndXp(userId: string, xpGain: number, badgeIds: string[]) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  if (!row) return;
  const today = todayISO();
  const yesterday = todayISO(-1);
  let streak = Number(row.streak) || 0;
  let freeze = Number(row.streak_freeze) || 0;
  const lastActive = String(row.last_active_date || '');

  if (lastActive !== today) {
    if (lastActive === yesterday) streak += 1;
    else if (lastActive === todayISO(-2) && freeze) {
      streak += 1;
      freeze = 0;
    } else {
      streak = 1;
    }
  }
  if (streak > 0 && streak % 7 === 0) freeze = 1;

  const activeDates = Array.from(new Set([...safeJsonParse<string[]>(row.active_dates_json, []), today])).slice(-90);
  const newXp = (Number(row.xp) || 0) + xpGain;
  const newLv = Math.max(1, Math.floor(newXp / 150) + 1);
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE users SET xp = ?, level_number = ?, streak = ?, streak_freeze = ?, last_active_date = ?, active_dates_json = ?, last_practice_at = ?, updated_at = ? WHERE id = ?'
  ).run(newXp, newLv, streak, freeze, today, JSON.stringify(activeDates), now, now, userId);

  const insertBadge = db.prepare('INSERT OR IGNORE INTO badges (id, user_id, badge_id, earned_at) VALUES (?, ?, ?, ?)');
  const toAward = [...badgeIds];
  if (streak >= 7) toAward.push('streak_7');
  for (const bid of toAward) {
    insertBadge.run(uid('bdg'), userId, bid, now);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const isSecureReq = (req: Request) =>
    req.secure || req.headers['x-forwarded-proto'] === 'https';

  const listLocalTables = () =>
    (
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC")
        .all() as Array<{ name: string }>
    ).map((r) => String(r.name));

  // --- Health & Public Settings ---
  app.get('/api/health', (_req, res) => {
    let dbReachable = false;
    let tables: string[] = [];
    try {
      tables = listLocalTables();
      dbReachable = true;
    } catch {
      dbReachable = false;
    }
    const secrets = {
      GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY),
      AUTH_SECRET: Boolean(AUTH_SECRET),
      ADMIN_PASSCODE: Boolean(ADMIN_PASSCODE),
    };
    const ok = dbReachable && tables.length > 0 && secrets.GEMINI_API_KEY && secrets.AUTH_SECRET && secrets.ADMIN_PASSCODE;
    res.json({
      ok,
      dbBound: true,
      dbReachable,
      tables,
      secrets,
      version: '2.0.0',
    });
  });

  app.post('/api/admin/init-db', async (req: Request, res: Response) => {
    const bodyPass = String((req.body as { passcode?: string } | undefined)?.passcode || '');
    const headerPass = String(req.headers['x-admin-passcode'] || '');
    const supplied = (bodyPass || headerPass).trim();
    const validPass = Boolean(ADMIN_PASSCODE && supplied && supplied === ADMIN_PASSCODE);
    const session = validPass ? null : await getSession(req);
    if (!validPass && session?.role !== 'admin') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Valid ADMIN_PASSCODE required.' });
      return;
    }
    const sql = fs.readFileSync(path.resolve(process.cwd(), 'schema.sql'), 'utf-8');
    db.exec(sql);
    res.json({ ok: true, tables: listLocalTables() });
  });

  app.get('/api/public-settings', (_req, res) => {
    res.json(getSettingsMap());
  });

  // --- AUTH: Username + 4-digit PIN (single Continue flow) ---
  app.post('/api/auth/continue', async (req: Request, res: Response) => {
    try {
      const { username, pin } = req.body ?? {};
      const { key, display } = normalizeUsername(username);
      const pinStr = String(pin || '').trim();

      if (!key || key.length < 2) {
        res.status(400).json({ error: 'INVALID_USERNAME', message: 'Please enter your name (at least 2 letters).' });
        return;
      }
      if (!/^\d{4}$/.test(pinStr)) {
        res.status(400).json({ error: 'INVALID_PIN', message: 'Please enter a 4-digit PIN.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM users WHERE username_key = ?').get(key) as Record<string, unknown> | undefined;
      let userId: string;
      let isNewUser = false;
      const now = new Date().toISOString();

      if (existing) {
        const ok = await verifyPin(pinStr, String(existing.pin_salt), String(existing.pin_hash));
        if (!ok) {
          res.status(401).json({ error: 'WRONG_PIN', message: 'Wrong PIN, try again.' });
          return;
        }
        userId = String(existing.id);
      } else {
        isNewUser = true;
        userId = uid('usr');
        const salt = generateSalt();
        const hash = await hashPin(pinStr, salt);
        db.prepare(
          `INSERT INTO users (id, username_key, display_name, pin_hash, pin_salt, role, level, goal, buddy_id, weekly_goal, xp, level_number, streak, streak_freeze, last_active_date, active_dates_json, last_practice_at, onboarding_done, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'student', 'college', 'IIT', 'balu', 3, 0, 1, 0, 0, '', '[]', '', 0, ?, ?)`
        ).run(userId, key, display, hash, salt, now, now);
      }

      const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
      const token = await signSessionToken({ uid: userId, role: 'student', exp, jti: randomToken(12) }, AUTH_SECRET);
      const tokenHash = await sha256Hex(token);
      db.prepare('INSERT INTO sessions_auth (token_hash, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
        tokenHash,
        userId,
        'student',
        exp,
        now
      );

      res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureReq(req)));
      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
      const mapped = mapUserRow(userRow);
      res.json({
        ok: true,
        token,
        isNewUser,
        profileComplete: mapped.onboardingDone,
        user: mapped,
      });
    } catch (err) {
      console.error('[auth/continue]', err);
      res.status(500).json({ error: 'AUTH_ERROR', message: 'Could not sign in right now. Please try again.' });
    }
  });

  app.post('/api/auth/admin', async (req: Request, res: Response) => {
    try {
      const { passcode } = req.body ?? {};
      if (String(passcode || '').trim() !== ADMIN_PASSCODE) {
        res.status(401).json({ error: 'WRONG_PASSCODE', message: 'Wrong admin passcode, try again.' });
        return;
      }

      const now = new Date().toISOString();
      let adminUser = db.prepare("SELECT id FROM users WHERE username_key = '__admin__'").get() as { id: string } | undefined;
      if (!adminUser) {
        const salt = generateSalt();
        const hash = await hashPin(randomToken(8), salt);
        const id = 'usr_admin_root';
        db.prepare(
          `INSERT INTO users (id, username_key, display_name, pin_hash, pin_salt, role, onboarding_done, created_at, updated_at)
           VALUES (?, '__admin__', 'Teacher / Admin', ?, ?, 'admin', 1, ?, ?)`
        ).run(id, hash, salt, now, now);
        adminUser = { id };
      }

      const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
      const token = await signSessionToken({ uid: adminUser.id, role: 'admin', exp, jti: randomToken(12) }, AUTH_SECRET);
      const tokenHash = await sha256Hex(token);
      db.prepare('INSERT INTO sessions_auth (token_hash, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
        tokenHash,
        adminUser.id,
        'admin',
        exp,
        now
      );

      res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureReq(req)));
      res.json({ ok: true, token, role: 'admin' });
    } catch (err) {
      console.error('[auth/admin]', err);
      res.status(500).json({ error: 'AUTH_ERROR', message: 'Admin login failed.' });
    }
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const rawToken = extractAuthToken(req.headers.authorization, req.headers.cookie);
    if (rawToken) {
      const tokenHash = await sha256Hex(rawToken);
      db.prepare('DELETE FROM sessions_auth WHERE token_hash = ?').run(tokenHash);
    }
    res.setHeader('Set-Cookie', buildClearCookie(isSecureReq(req)));
    res.json({ ok: true });
  });

  // --- ME: Hydrate ALL student data from SQLite ---
  app.get('/api/me', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session) {
      res.status(401).json({ authenticated: false, error: 'UNAUTHORIZED' });
      return;
    }
    if (session.role === 'admin') {
      res.json({ authenticated: true, role: 'admin', settings: getSettingsMap() });
      return;
    }
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid) as Record<string, unknown> | undefined;
    if (!userRow) {
      res.status(401).json({ authenticated: false, error: 'UNAUTHORIZED' });
      return;
    }

    const user = mapUserRow(userRow);
    const reports = (db.prepare('SELECT * FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 60').all(user.id) as Record<string, unknown>[]).map(mapReportRow);
    const attempts = (db.prepare('SELECT * FROM quiz_attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 100').all(user.id) as Record<string, unknown>[]).map((a) => ({
      id: String(a.id),
      quizId: String(a.quiz_id),
      quizTitle: String(a.quiz_title),
      userId: String(a.user_id),
      userName: String(a.user_name),
      level: String(a.level),
      isDaily: Boolean(a.is_daily),
      score: Number(a.score),
      total: Number(a.total),
      accuracy: Number(a.accuracy),
      answers: safeJsonParse(a.answers_json, []),
      completedAt: String(a.completed_at),
    }));

    const activeRow = db.prepare("SELECT * FROM interviews WHERE user_id = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1").get(user.id) as Record<string, unknown> | undefined;
    let resumableInterview = null;
    if (activeRow) {
      const turnRows = db.prepare('SELECT * FROM turns WHERE interview_id = ? ORDER BY turn_index ASC').all(String(activeRow.id)) as Record<string, unknown>[];
      resumableInterview = {
        id: String(activeRow.id),
        topicType: String(activeRow.topic_type),
        subject: String(activeRow.subject || ''),
        judgeId: String(activeRow.judge_id),
        questionLimit: activeRow.question_limit === null ? null : Number(activeRow.question_limit),
        currentIndex: Number(activeRow.current_index) || 0,
        summary: String(activeRow.summary || ''),
        cameraNotes: safeJsonParse(activeRow.camera_notes_json, []),
        durationSec: Number(activeRow.duration_sec) || 0,
        startedAt: String(activeRow.started_at),
        turns: turnRows.map((t) => ({
          id: String(t.id),
          turnIndex: Number(t.turn_index),
          questionText: String(t.question_text),
          studentAnswer: String(t.student_answer),
          isFollowUp: Boolean(t.is_follow_up),
          usedHint: Boolean(t.used_hint),
          typedFallback: Boolean(t.typed_fallback),
          skipped: Boolean(t.skipped),
          durationSec: Number(t.duration_sec),
          wpm: Number(t.wpm),
          pauseCount: Number(t.pause_count),
          fillerCounts: safeJsonParse(t.filler_counts_json, {}),
          evalJson: safeJsonParse(t.eval_json, null),
        })),
      };
    }

    const grammar = (db.prepare('SELECT * FROM grammar_progress WHERE user_id = ?').all(user.id) as Record<string, unknown>[]).map((g) => ({
      topic: String(g.topic),
      fixedCount: Number(g.fixed_count) || 0,
      attemptCount: Number(g.attempt_count) || 0,
      masteryPct: Number(g.mastery_pct) || 0,
      pendingMistakes: safeJsonParse(g.pending_mistakes_json, []),
      nextReviewDate: String(g.next_review_date || ''),
    }));

    const notes = (db.prepare('SELECT * FROM notes WHERE to_user_id = ? AND read = 0 ORDER BY created_at DESC').all(user.id) as Record<string, unknown>[]).map((n) => ({
      id: String(n.id),
      toUserId: String(n.to_user_id),
      fromName: String(n.from_name),
      message: String(n.message),
      createdAt: String(n.created_at),
      read: Boolean(n.read),
    }));

    const assignedQuizzes = (db.prepare("SELECT * FROM quizzes WHERE status = 'published' ORDER BY updated_at DESC").all() as Record<string, unknown>[])
      .map(mapQuizRow)
      .filter(
        (q) =>
          q.audienceType === 'all' ||
          (q.audienceType === 'level' && (q.level === 'all' || q.level === user.level)) ||
          (q.audienceType === 'selected' && q.assignedStudentIds.includes(user.id))
      );

    res.json({
      authenticated: true,
      role: 'student',
      user,
      reports,
      attempts,
      resumableInterview,
      grammar,
      notes,
      assignedQuizzes,
      settings: getSettingsMap(),
    });
  });

  // --- Profile Update ---
  app.put('/api/profile', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'student') { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    const { level, goal, buddyId, weeklyGoal, onboardingDone } = req.body ?? {};
    const now = new Date().toISOString();
    const cur = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid) as Record<string, unknown>;
    db.prepare(
      'UPDATE users SET level = ?, goal = ?, buddy_id = ?, weekly_goal = ?, onboarding_done = ?, updated_at = ? WHERE id = ?'
    ).run(
      level || cur.level,
      goal || cur.goal,
      buddyId || cur.buddy_id,
      Number(weeklyGoal) || Number(cur.weekly_goal) || 3,
      onboardingDone !== undefined ? (onboardingDone ? 1 : 0) : Number(cur.onboarding_done),
      now,
      session.uid
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid) as Record<string, unknown>;
    res.json({ user: mapUserRow(updated) });
  });

  // --- Interviews & Autosaved Turns ---
  app.post('/api/interviews', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'student') { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid) as Record<string, unknown>;
    const { topicType, subject, judgeId, questionLimit } = req.body ?? {};
    const id = uid('int');
    const now = new Date().toISOString();
    // Mark older incomplete interviews completed so only newest stays resumable
    db.prepare("UPDATE interviews SET status = 'completed', ended_at = ? WHERE user_id = ? AND status = 'in_progress'").run(now, session.uid);
    db.prepare(
      `INSERT INTO interviews (id, user_id, user_name, level, goal, topic_type, subject, judge_id, question_limit, current_index, status, summary, camera_notes_json, duration_sec, started_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'in_progress', '', '[]', 0, ?)`
    ).run(id, session.uid, String(u.display_name), String(u.level), String(u.goal), String(topicType || 'general'), String(subject || ''), String(judgeId || 'judge_male'), questionLimit ?? null, now);
    res.json({ id, startedAt: now });
  });

  app.put('/api/interviews/:id', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session) { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    const { currentIndex, summary, cameraNotes, durationSec, status } = req.body ?? {};
    const existing = db.prepare('SELECT * FROM interviews WHERE id = ? AND user_id = ?').get(req.params.id, session.uid) as Record<string, unknown> | undefined;
    if (!existing) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    db.prepare(
      'UPDATE interviews SET current_index = ?, summary = ?, camera_notes_json = ?, duration_sec = ?, status = ?, ended_at = ? WHERE id = ?'
    ).run(
      currentIndex !== undefined ? Number(currentIndex) : Number(existing.current_index),
      summary !== undefined ? String(summary) : String(existing.summary),
      cameraNotes !== undefined ? JSON.stringify(cameraNotes) : String(existing.camera_notes_json),
      durationSec !== undefined ? Number(durationSec) : Number(existing.duration_sec),
      status || String(existing.status),
      status === 'completed' ? new Date().toISOString() : String(existing.ended_at || ''),
      req.params.id
    );
    res.json({ ok: true });
  });

  app.post('/api/interviews/:id/turns', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session) { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    const t = req.body ?? {};
    const id = t.id || uid('trn');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT OR REPLACE INTO turns (id, interview_id, user_id, turn_index, question_text, student_answer, is_follow_up, used_hint, typed_fallback, skipped, duration_sec, wpm, pause_count, filler_counts_json, eval_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.params.id,
      session.uid,
      Number(t.turnIndex) || 0,
      String(t.questionText || ''),
      String(t.studentAnswer || ''),
      t.isFollowUp ? 1 : 0,
      t.usedHint ? 1 : 0,
      t.typedFallback ? 1 : 0,
      t.skipped ? 1 : 0,
      Number(t.durationSec) || 0,
      Number(t.wpm) || 0,
      Number(t.pauseCount) || 0,
      JSON.stringify(t.fillerCounts || {}),
      t.evalJson ? JSON.stringify(t.evalJson) : '',
      now
    );
    db.prepare('UPDATE interviews SET current_index = ?, duration_sec = ? WHERE id = ? AND user_id = ?').run(
      (Number(t.turnIndex) || 0) + 1,
      Number(t.totalElapsedSec) || 0,
      req.params.id,
      session.uid
    );
    db.prepare('UPDATE users SET last_practice_at = ?, last_active_date = ? WHERE id = ?').run(now, todayISO(), session.uid);
    res.json({ id });
  });

  app.put('/api/turns/:id/eval', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session) { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    db.prepare('UPDATE turns SET eval_json = ? WHERE id = ? AND user_id = ?').run(
      JSON.stringify(req.body?.evalJson || {}),
      req.params.id,
      session.uid
    );
    res.json({ ok: true });
  });

  // --- Reports ---
  app.post('/api/reports', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'student') { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    const r = req.body ?? {};
    const id = r.id || uid('rep');
    const now = new Date().toISOString();
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid) as Record<string, unknown>;

    db.prepare(
      `INSERT OR REPLACE INTO reports (id, interview_id, user_id, user_name, level, goal, topic_type, subject, overall_score, scores_json, mistakes_json, filler_words_json, wpm, pauses, avg_answer_words, vocab_variety, strengths_json, weaknesses_json, tips_json, model_answers_json, coach_summary, web_coach_advice, web_coach_sources_json, next_practice_json, shared_with_teacher, previous_score, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(r.interviewId),
      session.uid,
      String(userRow.display_name),
      String(r.level || userRow.level),
      String(r.goal || userRow.goal),
      String(r.topicType || 'general'),
      String(r.subject || ''),
      Number(r.overallScore) || 0,
      JSON.stringify(r.scores || {}),
      JSON.stringify(r.mistakes || []),
      JSON.stringify(r.fillerWords || {}),
      Number(r.wpm) || 0,
      Number(r.pauses) || 0,
      Number(r.avgAnswerWords) || 0,
      Number(r.vocabVariety) || 0,
      JSON.stringify(r.strengths || []),
      JSON.stringify(r.weaknesses || []),
      JSON.stringify(r.tips || []),
      JSON.stringify(r.modelAnswers || []),
      String(r.coachSummary || ''),
      String(r.webCoachAdvice || ''),
      JSON.stringify(r.webCoachSources || []),
      JSON.stringify(r.nextPractice || []),
      r.sharedWithTeacher ? 1 : 0,
      r.previousScore ?? null,
      now
    );

    db.prepare("UPDATE interviews SET status = 'completed', report_id = ?, ended_at = ? WHERE id = ? AND user_id = ?").run(
      id,
      now,
      String(r.interviewId),
      session.uid
    );

    const turnCountRow = db.prepare('SELECT COUNT(*) as c FROM turns WHERE interview_id = ?').get(String(r.interviewId)) as { c: number };
    const badges = ['first_interview'];
    const sc = r.scores || {};
    if (Number(sc.grammar) >= 8) badges.push('grammar_hero');
    if (Number(sc.fluency) >= 8) badges.push('fluent_speaker');
    if (Number(sc.confidence) >= 8) badges.push('confidence_star');
    if (Number(r.overallScore) >= 85) badges.push('interview_ready');
    if (r.previousScore !== undefined && Number(r.overallScore) - Number(r.previousScore) >= 10) badges.push('comeback_kid');
    if (turnCountRow.c >= 20) badges.push('marathon');

    const xpGain = 60 + (Number(r.overallScore) >= 80 ? 25 : 0);
    applyStreakAndXp(session.uid, xpGain, badges);

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid) as Record<string, unknown>;
    const savedRep = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ report: mapReportRow(savedRep), user: mapUserRow(updatedUser), xpGain });
  });

  app.put('/api/reports/:id/share', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session) { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    db.prepare('UPDATE reports SET shared_with_teacher = 1 WHERE id = ? AND user_id = ?').run(req.params.id, session.uid);
    res.json({ ok: true });
  });

  // --- Quiz Attempts ---
  app.post('/api/quiz-attempts', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'student') { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    const a = req.body ?? {};
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid) as Record<string, unknown>;
    const id = uid('qa');
    const now = new Date().toISOString();
    const score = Number(a.score) || 0;
    const total = Number(a.total) || 1;
    const accuracy = Math.round((score / total) * 100);

    db.prepare(
      `INSERT INTO quiz_attempts (id, quiz_id, quiz_title, user_id, user_name, level, is_daily, score, total, accuracy, answers_json, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, String(a.quizId), String(a.quizTitle || 'Quiz'), session.uid, String(u.display_name), String(u.level), a.isDaily ? 1 : 0, score, total, accuracy, JSON.stringify(a.answers || []), now);

    const xpGain = (a.isDaily ? 40 : 35) + (accuracy === 100 ? 20 : 0);
    applyStreakAndXp(session.uid, xpGain, accuracy >= 90 ? ['quiz_master'] : []);
    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid) as Record<string, unknown>;
    res.json({ id, accuracy, xpGain, user: mapUserRow(updatedUser) });
  });

  // --- Grammar Progress ---
  app.put('/api/grammar-progress', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'student') { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    const { topic, fixedCount, attemptCount, masteryPct, pendingMistakes, nextReviewDate } = req.body ?? {};
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO grammar_progress (id, user_id, topic, fixed_count, attempt_count, mastery_pct, pending_mistakes_json, next_review_date, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, topic) DO UPDATE SET
         fixed_count = excluded.fixed_count,
         attempt_count = excluded.attempt_count,
         mastery_pct = excluded.mastery_pct,
         pending_mistakes_json = excluded.pending_mistakes_json,
         next_review_date = excluded.next_review_date,
         updated_at = excluded.updated_at`
    ).run(
      uid('gp'),
      session.uid,
      String(topic || 'grammar'),
      Number(fixedCount) || 0,
      Number(attemptCount) || 0,
      Math.min(100, Math.max(0, Number(masteryPct) || 0)),
      JSON.stringify(pendingMistakes || []),
      String(nextReviewDate || ''),
      now
    );
    res.json({ ok: true });
  });

  app.put('/api/notes/:id/read', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session) { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
    db.prepare('UPDATE notes SET read = 1 WHERE id = ? AND to_user_id = ?').run(req.params.id, session.uid);
    res.json({ ok: true });
  });

  // --- Custom Questions (readable by students during interviews, editable by admin) ---
  app.get('/api/custom-questions', async (_req: Request, res: Response) => {
    const rows = db.prepare('SELECT * FROM custom_questions ORDER BY created_at DESC').all() as Record<string, unknown>[];
    res.json(
      rows.map((q) => ({
        id: String(q.id),
        level: String(q.level),
        topicType: String(q.topic_type),
        subject: String(q.subject || 'General'),
        question: String(q.question),
        followUp: String(q.follow_up || ''),
        idealNote: String(q.ideal_note || ''),
        active: Boolean(q.active),
        createdAt: String(q.created_at),
      }))
    );
  });

  // --- Admin Protected Routes ---
  app.get('/api/admin/overview', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'admin') { res.status(403).json({ error: 'FORBIDDEN' }); return; }
    const users = (db.prepare("SELECT * FROM users WHERE role = 'student' ORDER BY created_at DESC").all() as Record<string, unknown>[]).map(mapUserRow);
    const reports = (db.prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT 500').all() as Record<string, unknown>[]).map(mapReportRow);
    const attempts = (db.prepare('SELECT * FROM quiz_attempts ORDER BY completed_at DESC LIMIT 500').all() as Record<string, unknown>[]).map((a) => ({
      id: String(a.id),
      quizId: String(a.quiz_id),
      quizTitle: String(a.quiz_title),
      userId: String(a.user_id),
      userName: String(a.user_name),
      level: String(a.level),
      isDaily: Boolean(a.is_daily),
      score: Number(a.score),
      total: Number(a.total),
      accuracy: Number(a.accuracy),
      answers: safeJsonParse(a.answers_json, []),
      completedAt: String(a.completed_at),
    }));
    const quizzes = (db.prepare('SELECT * FROM quizzes ORDER BY updated_at DESC').all() as Record<string, unknown>[]).map(mapQuizRow);
    const customQuestions = (db.prepare('SELECT * FROM custom_questions ORDER BY created_at DESC').all() as Record<string, unknown>[]).map((q) => ({
      id: String(q.id),
      level: String(q.level),
      topicType: String(q.topic_type),
      subject: String(q.subject || 'General'),
      question: String(q.question),
      followUp: String(q.follow_up || ''),
      idealNote: String(q.ideal_note || ''),
      active: Boolean(q.active),
      createdAt: String(q.created_at),
    }));
    res.json({ users, reports, attempts, quizzes, customQuestions, settings: getSettingsMap() });
  });

  app.post('/api/admin/quizzes', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'admin') { res.status(403).json({ error: 'FORBIDDEN' }); return; }
    const q = req.body ?? {};
    const id = q.id || uid('quiz');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT OR REPLACE INTO quizzes (id, title, level, topic, due_date, audience_type, assigned_ids_json, questions_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, String(q.title), String(q.level || 'all'), String(q.topic || 'Grammar'), String(q.dueDate || ''), String(q.audienceType || 'all'), JSON.stringify(q.assignedStudentIds || []), JSON.stringify(q.questions || []), String(q.status || 'draft'), q.createdAt || now, now);
    res.json({ id });
  });

  app.delete('/api/admin/quizzes/:id', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'admin') { res.status(403).json({ error: 'FORBIDDEN' }); return; }
    db.prepare('DELETE FROM quizzes WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/custom-questions', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'admin') { res.status(403).json({ error: 'FORBIDDEN' }); return; }
    const q = req.body ?? {};
    const id = q.id || uid('cq');
    db.prepare(
      `INSERT OR REPLACE INTO custom_questions (id, level, topic_type, subject, question, follow_up, ideal_note, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, String(q.level || 'all'), String(q.topicType || 'general'), String(q.subject || 'General'), String(q.question), String(q.followUp || ''), String(q.idealNote || ''), q.active === false ? 0 : 1, q.createdAt || new Date().toISOString());
    res.json({ id });
  });

  app.delete('/api/admin/custom-questions/:id', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'admin') { res.status(403).json({ error: 'FORBIDDEN' }); return; }
    db.prepare('DELETE FROM custom_questions WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/notes', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'admin') { res.status(403).json({ error: 'FORBIDDEN' }); return; }
    const { toUserId, message } = req.body ?? {};
    if (!toUserId || !String(message || '').trim()) { res.status(400).json({ error: 'INVALID' }); return; }
    const id = uid('note');
    db.prepare('INSERT INTO notes (id, to_user_id, from_name, message, read, created_at) VALUES (?, ?, ?, ?, 0, ?)').run(
      id,
      String(toUserId),
      'Your Teacher',
      String(message).trim(),
      new Date().toISOString()
    );
    res.json({ id });
  });

  app.put('/api/admin/settings', async (req: Request, res: Response) => {
    const session = await getSession(req);
    if (!session || session.role !== 'admin') { res.status(403).json({ error: 'FORBIDDEN' }); return; }
    const next = { ...getSettingsMap(), ...(req.body ?? {}) };
    db.prepare('INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'app_settings',
      JSON.stringify(next),
      new Date().toISOString()
    );
    res.json({ settings: next });
  });

  // --- UNIFIED GEMINI PROXY (/api/gemini) ---
  app.post('/api/gemini', async (req: Request, res: Response) => {
    try {
      const session = await getSession(req);
      const rateKey = session?.uid || req.ip || 'anon';
      if (!checkRateLimit(rateKey)) {
        res.status(429).json({ error: 'RATE_LIMITED', message: 'The coach is thinking, please wait a moment...' });
        return;
      }

      const { action, payload } = req.body ?? {};
      const settings = getSettingsMap();
      const textModel = String(settings.textModel || DEFAULT_TEXT_MODEL);
      const fastModel = String(settings.fastModel || DEFAULT_FAST_MODEL);
      const ai = getGeminiClient();

      // Cache identical read-heavy requests (e.g. web coach advice)
      if (action === 'web-coach') {
        const cacheKey = await sha256Hex(`wc:${payload?.institute}:${payload?.level}:${payload?.topicType}`);
        const hit = db.prepare('SELECT value_json, created_at FROM ai_cache WHERE cache_key = ?').get(cacheKey) as
          | { value_json: string; created_at: number }
          | undefined;
        if (hit && Date.now() - hit.created_at < 7 * 86400000) {
          res.json(JSON.parse(hit.value_json));
          return;
        }
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: textModel,
            input: `Give 3 concise, practical sentences of current advice for a ${payload?.level} candidate preparing for ${payload?.institute} (${payload?.topicType}) interviews, noting what real panels focus on. Focus areas: ${(payload?.weaknesses || []).join(', ')}.`,
            tools: payload?.level === 'junior' ? undefined : [{ type: 'google_search' }],
            store: false,
          })
        );
        const sources: Array<{ url: string; title?: string }> = [];
        for (const step of interaction.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'text') {
                for (const ann of block.annotations ?? []) {
                  if (ann.type === 'url_citation' && ann.url && !sources.some((s) => s.url === ann.url)) {
                    sources.push({ url: ann.url, title: ann.title });
                  }
                }
              }
            }
          }
        }
        const out = { advice: (interaction.output_text || '').trim(), sources: sources.slice(0, 4) };
        db.prepare('INSERT OR REPLACE INTO ai_cache (cache_key, value_json, created_at) VALUES (?, ?, ?)').run(
          cacheKey,
          JSON.stringify(out),
          Date.now()
        );
        res.json(out);
        return;
      }

      if (action === 'hint') {
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: fastModel,
            input: `Candidate is paused on: "${payload?.question}". Give ONE brief sentence-starter hint (max 15 words). Do not give the full answer.`,
            generation_config: { thinking_level: 'minimal' },
            store: false,
          })
        );
        res.json({ text: (interaction.output_text || '').trim() });
        return;
      }

      if (action === 'turn') {
        const sys = `You are a formal, courteous senior interviewer at a premier institution, interviewing a candidate at ${payload?.level} for ${payload?.goal} on ${payload?.topicType}. Ask exactly ONE question at a time, clear and concise. Use formal, respectful language: 'Good morning', 'Thank you', 'Could you elaborate?'. React in at most one short sentence. Ask answer-aware follow-ups testing clarity of thought, reasoning and communication. Never reveal scores or mistakes during the interview. Never be rude or humiliating. For children, remain formal but use simple words. Keep spoken output under 35 words. Stay age-appropriate. Never ask for personal data beyond the first name.`;
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: fastModel,
            system_instruction: sys,
            input: `Question ${payload?.questionIndex} (limit: ${payload?.limit || 'Unlimited'}). Allow follow-up: ${payload?.allowFollowUp}. Difficulty 1-5: ${payload?.difficulty}. Rolling summary: ${payload?.summary}. Student answered: "${String(payload?.studentAnswer || '').slice(0, 900)}". Next bank question if moving on: "${payload?.nextBankQuestion}".
Return JSON: { reaction, nextAction: "followup"|"next", spokenText (max 35 words), questionOnly, emotion: "neutral"|"pleased"|"thoughtful"|"encouraging"|"concerned", qualityEstimate: 1..5, summaryUpdate }`,
            generation_config: { thinking_level: 'minimal' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  reaction: { type: 'string' },
                  nextAction: { type: 'string', enum: ['followup', 'next'] },
                  spokenText: { type: 'string' },
                  questionOnly: { type: 'string' },
                  emotion: { type: 'string', enum: ['neutral', 'pleased', 'thoughtful', 'encouraging', 'concerned'] },
                  qualityEstimate: { type: 'number' },
                  summaryUpdate: { type: 'string' },
                },
                required: ['reaction', 'nextAction', 'spokenText', 'questionOnly', 'emotion', 'qualityEstimate', 'summaryUpdate'],
              },
            },
            store: false,
          })
        );
        res.json(await parseJsonSafe(interaction.output_text || '{}', fastModel));
        return;
      }

      if (action === 'eval-turn') {
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: fastModel,
            input: `Compactly evaluate this single ${payload?.level} interview answer.
Q: ${String(payload?.question || '').slice(0, 300)}
A: ${String(payload?.answer || '').slice(0, 900)}
Return JSON: { score (0-10), mistakes: [{ original, corrected, explanation (max 15 words), type ("tenses"|"articles"|"prepositions"|"subject-verb"|"word choice"|"filler"|"too short"|"unclear") }], note (1 short line), modelAnswer (concise 1-2 sentences) }. Max 3 mistakes.`,
            generation_config: { thinking_level: 'minimal' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  score: { type: 'number' },
                  mistakes: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        original: { type: 'string' },
                        corrected: { type: 'string' },
                        explanation: { type: 'string' },
                        type: { type: 'string' },
                      },
                      required: ['original', 'corrected', 'explanation', 'type'],
                    },
                  },
                  note: { type: 'string' },
                  modelAnswer: { type: 'string' },
                },
                required: ['score', 'mistakes', 'note', 'modelAnswer'],
              },
            },
            store: false,
          })
        );
        res.json(await parseJsonSafe(interaction.output_text || '{}', fastModel));
        return;
      }

      if (action === 'finalize-report') {
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: fastModel,
            input: `Aggregate this interview quickly.
Level: ${payload?.level} | Goal: ${payload?.goal} | Avg Turn Score: ${payload?.avgTurnScore}/10 | WPM: ${payload?.wpm} | Fillers: ${JSON.stringify(payload?.fillerWords)} | Mistakes count: ${payload?.mistakeCount}
Weak notes: ${JSON.stringify((payload?.notes || []).slice(0, 6))}
Return JSON: { strengths (3 short strings), weaknesses (2 short strings), tips (EXACTLY 5 objects { title, detail, exercise }), coachSummary (3 encouraging sentences), nextPractice (3 short strings) }.`,
            generation_config: { thinking_level: 'minimal' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  strengths: { type: 'array', items: { type: 'string' } },
                  weaknesses: { type: 'array', items: { type: 'string' } },
                  tips: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        detail: { type: 'string' },
                        exercise: { type: 'string' },
                      },
                      required: ['title', 'detail', 'exercise'],
                    },
                  },
                  coachSummary: { type: 'string' },
                  nextPractice: { type: 'array', items: { type: 'string' } },
                },
                required: ['strengths', 'weaknesses', 'tips', 'coachSummary', 'nextPractice'],
              },
            },
            store: false,
          })
        );
        res.json(await parseJsonSafe(interaction.output_text || '{}', fastModel));
        return;
      }

      if (action === 'observe-frame') {
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: fastModel,
            input: [
              {
                type: 'image',
                mime_type: 'image/jpeg',
                data: String(payload?.imageBase64 || '').replace(/^data:image\/\w+;base64,/, ''),
              },
              {
                type: 'text',
                text: 'Observe interview posture/eye contact kindly. Return JSON: { eyeContact: "good"|"fair"|"away", posture: "upright"|"slouching"|"leaning", smile: "warm"|"neutral"|"tense", notes (max 8 words) }.',
              },
            ],
            generation_config: { thinking_level: 'minimal' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  eyeContact: { type: 'string', enum: ['good', 'fair', 'away'] },
                  posture: { type: 'string', enum: ['upright', 'slouching', 'leaning'] },
                  smile: { type: 'string', enum: ['warm', 'neutral', 'tense'] },
                  notes: { type: 'string' },
                },
                required: ['eyeContact', 'posture', 'smile', 'notes'],
              },
            },
            store: false,
          })
        );
        res.json(await parseJsonSafe(interaction.output_text || '{}', fastModel));
        return;
      }

      if (action === 'generate-quiz') {
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: textModel,
            system_instruction:
              'Write like an experienced school English teacher setting an exam paper. Vary the format and topic. Avoid cliche AI phrasing, avoid generic examples, avoid starting multiple questions the same way, avoid "delve", "tapestry", "realm". Use realistic, everyday Indian contexts. Distractors must reflect typical student mistakes. Keep explanations under 20 words.',
            input: `Generate ${Math.min(12, Math.max(3, Number(payload?.count) || 5))} multiple-choice questions on "${payload?.topic}" for level "${payload?.level}". Return JSON: { questions: [{ prompt, options (4 strings), correctIndex (0-3), explanation, topic }] }.`,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  questions: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        prompt: { type: 'string' },
                        options: { type: 'array', items: { type: 'string' } },
                        correctIndex: { type: 'number' },
                        explanation: { type: 'string' },
                        topic: { type: 'string' },
                      },
                      required: ['prompt', 'options', 'correctIndex', 'explanation', 'topic'],
                    },
                  },
                },
                required: ['questions'],
              },
            },
            store: false,
          })
        );
        res.json(await parseJsonSafe(interaction.output_text || '{}', textModel));
        return;
      }

      if (action === 'weak-areas-summary') {
        const interaction = await withRetry(() =>
          ai.interactions.create({
            model: fastModel,
            input: `You are a lead English coach reviewing class-wide performance. Write 3 crisp sentences recommending what to drill this week. Data: ${JSON.stringify(payload?.stats || {}).slice(0, 3000)}`,
            store: false,
          })
        );
        res.json({ summary: (interaction.output_text || '').trim() });
        return;
      }

      res.status(400).json({ error: 'UNKNOWN_ACTION' });
    } catch (err) {
      console.error('[api/gemini]', err);
      res.status(503).json({ error: 'AI_BUSY', message: 'The coach is thinking, please wait a moment...' });
    }
  });

  // Vite middleware in dev / static dist in prod
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
    }
  }

  const server = http.createServer(app);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SpeakUp Interview Academy (v2) running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot failed:', err);
  process.exit(1);
});
