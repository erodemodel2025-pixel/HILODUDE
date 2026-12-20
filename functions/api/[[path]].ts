// Cloudflare Pages Function: /functions/api/[[path]].ts
// Runs natively on Cloudflare Edge with D1 (env.DB) + encrypted secrets:
//   GEMINI_API_KEY, AUTH_SECRET, ADMIN_PASSCODE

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
} from '../../server/crypto';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch?(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

interface Env {
  DB: D1Database;
  GEMINI_API_KEY: string;
  AUTH_SECRET: string;
  ADMIN_PASSCODE: string;
  TEXT_MODEL?: string;
  FAST_MODEL?: string;
}

type RawEnv = Partial<Env>;

const APP_VERSION = '2.0.0';

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username_key TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, pin_hash TEXT NOT NULL, pin_salt TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student', level TEXT NOT NULL DEFAULT 'college', goal TEXT NOT NULL DEFAULT 'IIT', buddy_id TEXT NOT NULL DEFAULT 'balu', weekly_goal INTEGER NOT NULL DEFAULT 3, xp INTEGER NOT NULL DEFAULT 0, level_number INTEGER NOT NULL DEFAULT 1, streak INTEGER NOT NULL DEFAULT 0, streak_freeze INTEGER NOT NULL DEFAULT 0, last_active_date TEXT DEFAULT '', active_dates_json TEXT NOT NULL DEFAULT '[]', last_practice_at TEXT DEFAULT '', onboarding_done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions_auth (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student', expires_at INTEGER NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS interviews (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, user_name TEXT NOT NULL, level TEXT NOT NULL, goal TEXT NOT NULL, topic_type TEXT NOT NULL, subject TEXT DEFAULT '', judge_id TEXT NOT NULL, question_limit INTEGER, current_index INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'in_progress', summary TEXT NOT NULL DEFAULT '', camera_notes_json TEXT NOT NULL DEFAULT '[]', duration_sec INTEGER NOT NULL DEFAULT 0, started_at TEXT NOT NULL, ended_at TEXT DEFAULT '', report_id TEXT DEFAULT '', FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS turns (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL, user_id TEXT NOT NULL, turn_index INTEGER NOT NULL, question_text TEXT NOT NULL, student_answer TEXT NOT NULL DEFAULT '', is_follow_up INTEGER NOT NULL DEFAULT 0, used_hint INTEGER NOT NULL DEFAULT 0, typed_fallback INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0, duration_sec INTEGER NOT NULL DEFAULT 0, wpm INTEGER NOT NULL DEFAULT 0, pause_count INTEGER NOT NULL DEFAULT 0, filler_counts_json TEXT NOT NULL DEFAULT '{}', eval_json TEXT DEFAULT '', created_at TEXT NOT NULL, FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, interview_id TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL, user_name TEXT NOT NULL, level TEXT NOT NULL, goal TEXT NOT NULL, topic_type TEXT NOT NULL, subject TEXT DEFAULT '', overall_score INTEGER NOT NULL DEFAULT 0, scores_json TEXT NOT NULL, mistakes_json TEXT NOT NULL DEFAULT '[]', filler_words_json TEXT NOT NULL DEFAULT '{}', wpm INTEGER NOT NULL DEFAULT 0, pauses INTEGER NOT NULL DEFAULT 0, avg_answer_words INTEGER NOT NULL DEFAULT 0, vocab_variety INTEGER NOT NULL DEFAULT 0, strengths_json TEXT NOT NULL DEFAULT '[]', weaknesses_json TEXT NOT NULL DEFAULT '[]', tips_json TEXT NOT NULL DEFAULT '[]', model_answers_json TEXT NOT NULL DEFAULT '[]', coach_summary TEXT NOT NULL DEFAULT '', web_coach_advice TEXT DEFAULT '', web_coach_sources_json TEXT NOT NULL DEFAULT '[]', next_practice_json TEXT NOT NULL DEFAULT '[]', shared_with_teacher INTEGER NOT NULL DEFAULT 0, previous_score INTEGER, created_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS quizzes (id TEXT PRIMARY KEY, title TEXT NOT NULL, level TEXT NOT NULL DEFAULT 'all', topic TEXT NOT NULL DEFAULT 'Grammar', due_date TEXT DEFAULT '', audience_type TEXT NOT NULL DEFAULT 'all', assigned_ids_json TEXT NOT NULL DEFAULT '[]', questions_json TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS quiz_attempts (id TEXT PRIMARY KEY, quiz_id TEXT NOT NULL, quiz_title TEXT NOT NULL, user_id TEXT NOT NULL, user_name TEXT NOT NULL, level TEXT NOT NULL, is_daily INTEGER NOT NULL DEFAULT 0, score INTEGER NOT NULL, total INTEGER NOT NULL, accuracy INTEGER NOT NULL, answers_json TEXT NOT NULL DEFAULT '[]', completed_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS custom_questions (id TEXT PRIMARY KEY, level TEXT NOT NULL DEFAULT 'all', topic_type TEXT NOT NULL DEFAULT 'general', subject TEXT DEFAULT 'General', question TEXT NOT NULL, follow_up TEXT DEFAULT '', ideal_note TEXT DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS grammar_progress (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, topic TEXT NOT NULL, fixed_count INTEGER NOT NULL DEFAULT 0, attempt_count INTEGER NOT NULL DEFAULT 0, mastery_pct INTEGER NOT NULL DEFAULT 0, pending_mistakes_json TEXT NOT NULL DEFAULT '[]', next_review_date TEXT DEFAULT '', updated_at TEXT NOT NULL, UNIQUE(user_id, topic), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS badges (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, badge_id TEXT NOT NULL, earned_at TEXT NOT NULL, UNIQUE(user_id, badge_id), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, to_user_id TEXT NOT NULL, from_name TEXT NOT NULL, message TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ai_cache (cache_key TEXT PRIMARY KEY, value_json TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_interviews_user ON interviews(user_id, started_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_turns_interview ON turns(interview_id, turn_index ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_attempts_user ON quiz_attempts(user_id, completed_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_notes_user ON notes(to_user_id, read, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_grammar_user ON grammar_progress(user_id)`,
];

let schemaReady = false;

async function ensureSchema(db: D1Database, force = false): Promise<void> {
  if (schemaReady && !force) return;
  const stmts = SCHEMA_STATEMENTS.map((sql) => db.prepare(sql));
  if (typeof db.batch === 'function') {
    await db.batch(stmts);
  } else {
    for (const stmt of stmts) {
      await stmt.run();
    }
  }
  schemaReady = true;
}

async function listTables(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name ASC")
    .all<{ name: string }>();
  return results.map((r) => String(r.name));
}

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

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function safeParse<T>(s: unknown, fallback: T): T {
  if (typeof s !== 'string' || !s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function todayISO(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function stripFences(s: string): string {
  let c = s.trim();
  if (c.startsWith('```')) c = c.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return c.trim();
}

function extractOutputText(interaction: Record<string, unknown>): string {
  if (typeof interaction.output_text === 'string') return interaction.output_text;
  const steps = (interaction.steps as Array<Record<string, unknown>>) || [];
  let text = '';
  for (const s of steps) {
    if (s.type === 'model_output') {
      for (const c of (s.content as Array<Record<string, unknown>>) || []) {
        if (c.type === 'text' && typeof c.text === 'string') text += c.text;
      }
    }
  }
  return text;
}

function extractSources(interaction: Record<string, unknown>): Array<{ url: string; title?: string }> {
  const sources: Array<{ url: string; title?: string }> = [];
  const steps = (interaction.steps as Array<Record<string, unknown>>) || [];
  for (const s of steps) {
    if (s.type === 'model_output') {
      for (const c of (s.content as Array<Record<string, unknown>>) || []) {
        if (c.type === 'text') {
          for (const ann of (c.annotations as Array<Record<string, unknown>>) || []) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string' && !sources.some((x) => x.url === ann.url)) {
              sources.push({ url: ann.url, title: typeof ann.title === 'string' ? ann.title : undefined });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 4);
}

async function callGeminiRest(env: Env, model: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured.');
  const delays = [1000, 2000, 4000];
  let lastErr: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify({ model, store: false, ...body }),
      });
      if ((res.status === 429 || res.status === 503) && i < 2) {
        await new Promise((r) => setTimeout(r, delays[i]));
        continue;
      }
      if (!res.ok) throw new Error(`Gemini error ${res.status}`);
      return (await res.json()) as Record<string, unknown>;
    } catch (err) {
      lastErr = err;
      if (i < 2) await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
  throw lastErr;
}

async function parseJsonSafe(raw: string, env: Env, model: string): Promise<Record<string, unknown>> {
  const clean = stripFences(raw);
  try {
    return JSON.parse(clean);
  } catch {
    const a = clean.indexOf('{');
    const b = clean.lastIndexOf('}');
    if (a !== -1 && b > a) {
      try {
        return JSON.parse(clean.slice(a, b + 1));
      } catch {
        // fallback repair below
      }
    }
    const fixed = await callGeminiRest(env, model, {
      system_instruction: 'Return strictly valid JSON only. No fences, no commentary.',
      input: clean.slice(0, 6000),
      response_format: { type: 'text', mime_type: 'application/json' },
    });
    return JSON.parse(stripFences(extractOutputText(fixed) || '{}'));
  }
}

async function getSession(request: Request, env: Env) {
  const raw = extractAuthToken(request.headers.get('Authorization'), request.headers.get('Cookie'));
  if (!raw) return null;
  const payload = await verifySessionToken(raw, env.AUTH_SECRET);
  if (!payload) return null;
  const tokenHash = await sha256Hex(raw);
  const row = await env.DB.prepare('SELECT user_id, role, expires_at FROM sessions_auth WHERE token_hash = ?')
    .bind(tokenHash)
    .first<{ user_id: string; role: string; expires_at: number }>();
  if (!row || row.expires_at < Date.now()) return null;
  return { ...payload, role: row.role === 'admin' ? ('admin' as const) : ('student' as const) };
}

async function getSettingsMap(env: Env): Promise<Record<string, unknown>> {
  const row = await env.DB.prepare('SELECT value_json FROM settings WHERE key = ?')
    .bind('app_settings')
    .first<{ value_json: string }>();
  return {
    enableCamera: true,
    defaultQuestionCount: 5,
    textModel: env.TEXT_MODEL || 'gemini-helium',
    fastModel: env.FAST_MODEL || 'gemini-3.5-flash-lite',
    customBuddies: [],
    ...safeParse<Record<string, unknown>>(row?.value_json, {}),
  };
}

async function mapUserRow(env: Env, u: Record<string, unknown>) {
  const { results: badgeRows } = await env.DB.prepare('SELECT badge_id FROM badges WHERE user_id = ?')
    .bind(String(u.id))
    .all<{ badge_id: string }>();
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
    activeDates: safeParse<string[]>(u.active_dates_json, []),
    lastPracticeAt: String(u.last_practice_at || ''),
    onboardingDone: Boolean(u.onboarding_done),
    badges: badgeRows.map((b) => b.badge_id),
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
    scores: safeParse(r.scores_json, {}),
    mistakes: safeParse(r.mistakes_json, []),
    fillerWords: safeParse(r.filler_words_json, {}),
    wpm: Number(r.wpm) || 0,
    pauses: Number(r.pauses) || 0,
    avgAnswerWords: Number(r.avg_answer_words) || 0,
    vocabVariety: Number(r.vocab_variety) || 0,
    strengths: safeParse(r.strengths_json, []),
    weaknesses: safeParse(r.weaknesses_json, []),
    tips: safeParse(r.tips_json, []),
    modelAnswers: safeParse(r.model_answers_json, []),
    coachSummary: String(r.coach_summary || ''),
    webCoachAdvice: String(r.web_coach_advice || ''),
    webCoachSources: safeParse(r.web_coach_sources_json, []),
    nextPractice: safeParse(r.next_practice_json, []),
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
    assignedStudentIds: safeParse<string[]>(q.assigned_ids_json, []),
    questions: safeParse(q.questions_json, []),
    status: String(q.status),
    createdAt: String(q.created_at),
    updatedAt: String(q.updated_at),
  };
}

function mapAttemptRow(a: Record<string, unknown>) {
  return {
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
    answers: safeParse(a.answers_json, []),
    completedAt: String(a.completed_at),
  };
}

function mapCustomQuestionRow(q: Record<string, unknown>) {
  return {
    id: String(q.id),
    level: String(q.level),
    topicType: String(q.topic_type),
    subject: String(q.subject || 'General'),
    question: String(q.question),
    followUp: String(q.follow_up || ''),
    idealNote: String(q.ideal_note || ''),
    active: Boolean(q.active),
    createdAt: String(q.created_at),
  };
}

async function applyStreakAndXp(env: Env, userId: string, xpGain: number, badgeIds: string[]) {
  const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<Record<string, unknown>>();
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

  const activeDates = Array.from(new Set([...safeParse<string[]>(row.active_dates_json, []), today])).slice(-90);
  const newXp = (Number(row.xp) || 0) + xpGain;
  const newLv = Math.max(1, Math.floor(newXp / 150) + 1);
  const now = new Date().toISOString();

  await env.DB.prepare(
    'UPDATE users SET xp = ?, level_number = ?, streak = ?, streak_freeze = ?, last_active_date = ?, active_dates_json = ?, last_practice_at = ?, updated_at = ? WHERE id = ?'
  ).bind(newXp, newLv, streak, freeze, today, JSON.stringify(activeDates), now, now, userId).run();

  const toAward = [...badgeIds];
  if (streak >= 7) toAward.push('streak_7');
  for (const bid of toAward) {
    await env.DB.prepare('INSERT OR IGNORE INTO badges (id, user_id, badge_id, earned_at) VALUES (?, ?, ?, ?)')
      .bind(uid('bdg'), userId, bid, now)
      .run();
  }
}

export async function onRequest(context: { request: Request; env: RawEnv; params: { path?: string[] } }): Promise<Response> {
  const { request, env: rawEnv } = context;
  const url = new URL(request.url);
  const sub = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
  const method = request.method;
  const isSecure = url.protocol === 'https:';

  try {
    const secretsStatus = {
      GEMINI_API_KEY: Boolean(rawEnv.GEMINI_API_KEY && rawEnv.GEMINI_API_KEY.trim()),
      AUTH_SECRET: Boolean(rawEnv.AUTH_SECRET && rawEnv.AUTH_SECRET.trim()),
      ADMIN_PASSCODE: Boolean(rawEnv.ADMIN_PASSCODE && rawEnv.ADMIN_PASSCODE.trim()),
    };

    if (sub === 'health' && method === 'GET') {
      const dbBound = Boolean(rawEnv.DB);
      let dbReachable = false;
      let tables: string[] = [];
      if (rawEnv.DB) {
        try {
          await ensureSchema(rawEnv.DB);
          tables = await listTables(rawEnv.DB);
          dbReachable = true;
        } catch (err) {
          console.error('[Health DB Error]', err);
        }
      }
      const allSecrets =
        secretsStatus.GEMINI_API_KEY && secretsStatus.AUTH_SECRET && secretsStatus.ADMIN_PASSCODE;
      const ok = dbBound && dbReachable && tables.length > 0 && allSecrets;
      return json({
        ok,
        dbBound,
        dbReachable,
        tables,
        secrets: secretsStatus,
        version: APP_VERSION,
      });
    }

    if (sub === 'admin/init-db' && method === 'POST') {
      let bodyPass = '';
      try {
        const b = (await request.json()) as { passcode?: string };
        bodyPass = String(b?.passcode || '');
      } catch {
        // allow header or admin session auth
      }
      const headerPass = String(request.headers.get('x-admin-passcode') || '');
      const supplied = (bodyPass || headerPass).trim();
      const validPass = Boolean(rawEnv.ADMIN_PASSCODE && supplied && supplied === rawEnv.ADMIN_PASSCODE);
      let validSession = false;
      if (!validPass && rawEnv.DB && rawEnv.AUTH_SECRET) {
        await ensureSchema(rawEnv.DB);
        const sess = await getSession(request, rawEnv as Env);
        validSession = sess?.role === 'admin';
      }
      if (!validPass && !validSession) {
        return json({ error: 'FORBIDDEN', message: 'Valid ADMIN_PASSCODE required.' }, 403);
      }
      if (!rawEnv.DB) {
        return json({ error: 'DB_NOT_BOUND', message: 'D1 binding named DB is missing.' }, 500);
      }
      await ensureSchema(rawEnv.DB, true);
      const tables = await listTables(rawEnv.DB);
      return json({ ok: true, tables });
    }

    if (!rawEnv.DB) {
      return json(
        {
          error: 'DB_NOT_BOUND',
          message: 'Server setup incomplete: D1 database binding named DB is missing.',
        },
        503
      );
    }

    // Narrow to required Env for all DB-backed routes below
    const env = rawEnv as Env;

    // Ensure schema exists once per isolate before any DB-backed route runs
    await ensureSchema(env.DB);

    if (sub === 'public-settings' && method === 'GET') {
      return json(await getSettingsMap(env));
    }

    if (sub === 'auth/continue' && method === 'POST') {
      const { username, pin } = (await request.json()) as { username?: string; pin?: string };
      const { key, display } = normalizeUsername(username || '');
      const pinStr = String(pin || '').trim();
      if (key.length < 2) return json({ error: 'INVALID_USERNAME', message: 'Please enter your name (at least 2 letters).' }, 400);
      if (!/^\d{4}$/.test(pinStr)) return json({ error: 'INVALID_PIN', message: 'Please enter a 4-digit PIN.' }, 400);

      const existing = await env.DB.prepare('SELECT * FROM users WHERE username_key = ?').bind(key).first<Record<string, unknown>>();
      const now = new Date().toISOString();
      let userId: string;
      let isNewUser = false;

      if (existing) {
        const ok = await verifyPin(pinStr, String(existing.pin_salt), String(existing.pin_hash));
        if (!ok) return json({ error: 'WRONG_PIN', message: 'Wrong PIN, try again.' }, 401);
        userId = String(existing.id);
      } else {
        isNewUser = true;
        userId = uid('usr');
        const salt = generateSalt();
        const hash = await hashPin(pinStr, salt);
        await env.DB.prepare(
          `INSERT INTO users (id, username_key, display_name, pin_hash, pin_salt, role, level, goal, buddy_id, weekly_goal, xp, level_number, streak, streak_freeze, last_active_date, active_dates_json, last_practice_at, onboarding_done, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'student', 'college', 'IIT', 'balu', 3, 0, 1, 0, 0, '', '[]', '', 0, ?, ?)`
        ).bind(userId, key, display, hash, salt, now, now).run();
      }

      const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
      const token = await signSessionToken({ uid: userId, role: 'student', exp, jti: randomToken(12) }, env.AUTH_SECRET);
      await env.DB.prepare('INSERT INTO sessions_auth (token_hash, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(await sha256Hex(token), userId, 'student', exp, now).run();

      const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<Record<string, unknown>>();
      const mapped = u ? await mapUserRow(env, u) : null;
      return json(
        {
          ok: true,
          token,
          isNewUser,
          profileComplete: Boolean(mapped?.onboardingDone),
          user: mapped,
        },
        200,
        { 'Set-Cookie': buildSessionCookie(token, isSecure) }
      );
    }

    if (sub === 'auth/admin' && method === 'POST') {
      const { passcode } = (await request.json()) as { passcode?: string };
      if (!env.ADMIN_PASSCODE || String(passcode || '').trim() !== env.ADMIN_PASSCODE) {
        return json({ error: 'WRONG_PASSCODE', message: 'Wrong admin passcode, try again.' }, 401);
      }
      const now = new Date().toISOString();
      let admin = await env.DB.prepare("SELECT id FROM users WHERE username_key = '__admin__'").first<{ id: string }>();
      if (!admin) {
        const salt = generateSalt();
        const hash = await hashPin(randomToken(8), salt);
        await env.DB.prepare(
          `INSERT INTO users (id, username_key, display_name, pin_hash, pin_salt, role, onboarding_done, created_at, updated_at)
           VALUES ('usr_admin_root', '__admin__', 'Teacher / Admin', ?, ?, 'admin', 1, ?, ?)`
        ).bind(hash, salt, now, now).run();
        admin = { id: 'usr_admin_root' };
      }
      const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
      const token = await signSessionToken({ uid: admin.id, role: 'admin', exp, jti: randomToken(12) }, env.AUTH_SECRET);
      await env.DB.prepare('INSERT INTO sessions_auth (token_hash, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(await sha256Hex(token), admin.id, 'admin', exp, now).run();
      return json({ ok: true, token, role: 'admin' }, 200, { 'Set-Cookie': buildSessionCookie(token, isSecure) });
    }

    if (sub === 'auth/logout' && method === 'POST') {
      const raw = extractAuthToken(request.headers.get('Authorization'), request.headers.get('Cookie'));
      if (raw) {
        await env.DB.prepare('DELETE FROM sessions_auth WHERE token_hash = ?')
          .bind(await sha256Hex(raw))
          .run();
      }
      return json({ ok: true }, 200, { 'Set-Cookie': buildClearCookie(isSecure) });
    }

    if (sub === 'me' && method === 'GET') {
      const session = await getSession(request, env);
      if (!session) return json({ authenticated: false, error: 'UNAUTHORIZED' }, 401);
      const settings = await getSettingsMap(env);
      if (session.role === 'admin') return json({ authenticated: true, role: 'admin', settings });

      const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(session.uid).first<Record<string, unknown>>();
      if (!u) return json({ authenticated: false, error: 'UNAUTHORIZED' }, 401);
      const user = await mapUserRow(env, u);

      const { results: reportRows } = await env.DB.prepare('SELECT * FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 60').bind(session.uid).all();
      const { results: attemptRows } = await env.DB.prepare('SELECT * FROM quiz_attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 100').bind(session.uid).all();
      const { results: grammarRows } = await env.DB.prepare('SELECT * FROM grammar_progress WHERE user_id = ?').bind(session.uid).all();
      const { results: noteRows } = await env.DB.prepare('SELECT * FROM notes WHERE to_user_id = ? AND read = 0 ORDER BY created_at DESC').bind(session.uid).all();
      const { results: quizRows } = await env.DB.prepare("SELECT * FROM quizzes WHERE status = 'published' ORDER BY updated_at DESC").all();

      const activeRow = await env.DB.prepare("SELECT * FROM interviews WHERE user_id = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1")
        .bind(session.uid)
        .first<Record<string, unknown>>();
      let resumableInterview = null;
      if (activeRow) {
        const { results: tRows } = await env.DB.prepare('SELECT * FROM turns WHERE interview_id = ? ORDER BY turn_index ASC')
          .bind(String(activeRow.id))
          .all();
        resumableInterview = {
          id: String(activeRow.id),
          topicType: String(activeRow.topic_type),
          subject: String(activeRow.subject || ''),
          judgeId: String(activeRow.judge_id),
          questionLimit: activeRow.question_limit === null ? null : Number(activeRow.question_limit),
          currentIndex: Number(activeRow.current_index) || 0,
          summary: String(activeRow.summary || ''),
          cameraNotes: safeParse(activeRow.camera_notes_json, []),
          durationSec: Number(activeRow.duration_sec) || 0,
          startedAt: String(activeRow.started_at),
          turns: tRows.map((t) => ({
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
            fillerCounts: safeParse(t.filler_counts_json, {}),
            evalJson: safeParse(t.eval_json, null),
          })),
        };
      }

      const assignedQuizzes = quizRows
        .map(mapQuizRow)
        .filter(
          (q) =>
            q.audienceType === 'all' ||
            (q.audienceType === 'level' && (q.level === 'all' || q.level === user.level)) ||
            (q.audienceType === 'selected' && q.assignedStudentIds.includes(user.id))
        );

      return json({
        authenticated: true,
        role: 'student',
        user,
        reports: reportRows.map(mapReportRow),
        attempts: attemptRows.map(mapAttemptRow),
        resumableInterview,
        grammar: grammarRows.map((g) => ({
          topic: String(g.topic),
          fixedCount: Number(g.fixed_count) || 0,
          attemptCount: Number(g.attempt_count) || 0,
          masteryPct: Number(g.mastery_pct) || 0,
          pendingMistakes: safeParse(g.pending_mistakes_json, []),
          nextReviewDate: String(g.next_review_date || ''),
        })),
        notes: noteRows.map((n) => ({
          id: String(n.id),
          toUserId: String(n.to_user_id),
          fromName: String(n.from_name),
          message: String(n.message),
          createdAt: String(n.created_at),
          read: Boolean(n.read),
        })),
        assignedQuizzes,
        settings,
      });
    }

    if (sub === 'custom-questions' && method === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM custom_questions ORDER BY created_at DESC').all();
      return json(results.map(mapCustomQuestionRow));
    }

    // --- UNIFIED GEMINI PROXY ---
    if (sub === 'gemini' && method === 'POST') {
      const session = await getSession(request, env);
      const rateKey = session?.uid || request.headers.get('CF-Connecting-IP') || 'anon';
      if (!checkRateLimit(rateKey)) {
        return json({ error: 'RATE_LIMITED', message: 'The coach is thinking, please wait a moment...' }, 429);
      }
      const { action, payload } = (await request.json()) as { action: string; payload?: Record<string, unknown> };
      const settings = await getSettingsMap(env);
      const textModel = String(settings.textModel || env.TEXT_MODEL || 'gemini-helium');
      const fastModel = String(settings.fastModel || env.FAST_MODEL || 'gemini-3.5-flash-lite');

      if (action === 'web-coach') {
        const cacheKey = await sha256Hex(`wc:${payload?.institute}:${payload?.level}:${payload?.topicType}`);
        const hit = await env.DB.prepare('SELECT value_json, created_at FROM ai_cache WHERE cache_key = ?')
          .bind(cacheKey)
          .first<{ value_json: string; created_at: number }>();
        if (hit && Date.now() - hit.created_at < 7 * 86400000) {
          return json(JSON.parse(hit.value_json));
        }
        const res = await callGeminiRest(env, textModel, {
          input: `Give 3 concise, practical sentences of current advice for a ${payload?.level} candidate preparing for ${payload?.institute} (${payload?.topicType}) interviews, noting what real panels focus on. Focus areas: ${((payload?.weaknesses as string[]) || []).join(', ')}.`,
          tools: payload?.level === 'junior' ? undefined : [{ type: 'google_search' }],
        });
        const out = { advice: extractOutputText(res).trim(), sources: extractSources(res) };
        await env.DB.prepare('INSERT OR REPLACE INTO ai_cache (cache_key, value_json, created_at) VALUES (?, ?, ?)')
          .bind(cacheKey, JSON.stringify(out), Date.now())
          .run();
        return json(out);
      }

      if (action === 'hint') {
        const res = await callGeminiRest(env, fastModel, {
          input: `Candidate is paused on: "${payload?.question}". Give ONE brief sentence-starter hint (max 15 words). Do not give the full answer.`,
          generation_config: { thinking_level: 'minimal' },
        });
        return json({ text: extractOutputText(res).trim() });
      }

      if (action === 'turn') {
        const sys = `You are a formal, courteous senior interviewer at a premier institution, interviewing a candidate at ${payload?.level} for ${payload?.goal} on ${payload?.topicType}. Ask exactly ONE question at a time, clear and concise. Use formal, respectful language: 'Good morning', 'Thank you', 'Could you elaborate?'. React in at most one short sentence. Never reveal scores or mistakes during the interview. Keep spoken output under 35 words.`;
        const res = await callGeminiRest(env, fastModel, {
          system_instruction: sys,
          input: `Question ${payload?.questionIndex} (limit: ${payload?.limit || 'Unlimited'}). Allow follow-up: ${payload?.allowFollowUp}. Difficulty 1-5: ${payload?.difficulty}. Rolling summary: ${payload?.summary}. Student answered: "${String(payload?.studentAnswer || '').slice(0, 900)}". Next bank question: "${payload?.nextBankQuestion}". Return JSON {reaction,nextAction:"followup"|"next",spokenText,questionOnly,emotion:"neutral"|"pleased"|"thoughtful"|"encouraging"|"concerned",qualityEstimate,summaryUpdate}.`,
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
        });
        return json(await parseJsonSafe(extractOutputText(res) || '{}', env, fastModel));
      }

      if (action === 'eval-turn') {
        const res = await callGeminiRest(env, fastModel, {
          input: `Compactly evaluate this single ${payload?.level} interview answer. Q: ${String(payload?.question || '').slice(0, 300)} A: ${String(payload?.answer || '').slice(0, 900)} Return JSON {score (0-10),mistakes:[{original,corrected,explanation,type}],note,modelAnswer}. Max 3 mistakes.`,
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
        });
        return json(await parseJsonSafe(extractOutputText(res) || '{}', env, fastModel));
      }

      if (action === 'finalize-report') {
        const res = await callGeminiRest(env, fastModel, {
          input: `Aggregate this interview quickly. Level: ${payload?.level} | Goal: ${payload?.goal} | Avg Turn Score: ${payload?.avgTurnScore}/10 | WPM: ${payload?.wpm} | Fillers: ${JSON.stringify(payload?.fillerWords)} | Mistakes count: ${payload?.mistakeCount} | Notes: ${JSON.stringify(((payload?.notes as string[]) || []).slice(0, 6))}. Return JSON {strengths (3),weaknesses (2),tips (5 {title,detail,exercise}),coachSummary (3 sentences),nextPractice (3)}.`,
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
        });
        return json(await parseJsonSafe(extractOutputText(res) || '{}', env, fastModel));
      }

      if (action === 'observe-frame') {
        const res = await callGeminiRest(env, fastModel, {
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
        });
        return json(await parseJsonSafe(extractOutputText(res) || '{}', env, fastModel));
      }

      if (action === 'generate-quiz') {
        const res = await callGeminiRest(env, textModel, {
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
        });
        return json(await parseJsonSafe(extractOutputText(res) || '{}', env, textModel));
      }

      if (action === 'weak-areas-summary') {
        const res = await callGeminiRest(env, fastModel, {
          input: `You are a lead English coach reviewing class-wide performance. Write 3 crisp sentences recommending what to drill this week. Data: ${JSON.stringify(payload?.stats || {}).slice(0, 3000)}`,
        });
        return json({ summary: extractOutputText(res).trim() });
      }

      return json({ error: 'UNKNOWN_ACTION' }, 400);
    }

    // --- Authenticated routes ---
    const session = await getSession(request, env);
    if (!session) return json({ error: 'UNAUTHORIZED' }, 401);

    if (sub === 'profile' && method === 'PUT') {
      if (session.role !== 'student') return json({ error: 'FORBIDDEN' }, 403);
      const { level, goal, buddyId, weeklyGoal, onboardingDone } = (await request.json()) as Record<string, unknown>;
      const now = new Date().toISOString();
      const cur = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(session.uid).first<Record<string, unknown>>();
      await env.DB.prepare('UPDATE users SET level=?, goal=?, buddy_id=?, weekly_goal=?, onboarding_done=?, updated_at=? WHERE id=?')
        .bind(
          level || cur?.level || 'college',
          goal || cur?.goal || 'IIT',
          buddyId || cur?.buddy_id || 'balu',
          Number(weeklyGoal) || Number(cur?.weekly_goal) || 3,
          onboardingDone !== undefined ? (onboardingDone ? 1 : 0) : Number(cur?.onboarding_done) || 0,
          now,
          session.uid
        )
        .run();
      const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(session.uid).first<Record<string, unknown>>();
      return json({ user: updated ? await mapUserRow(env, updated) : null });
    }

    if (sub === 'interviews' && method === 'POST') {
      if (session.role !== 'student') return json({ error: 'FORBIDDEN' }, 403);
      const b = (await request.json()) as Record<string, unknown>;
      const id = uid('int');
      const now = new Date().toISOString();
      const u = await env.DB.prepare('SELECT display_name, level, goal FROM users WHERE id = ?').bind(session.uid).first<Record<string, unknown>>();
      await env.DB.prepare("UPDATE interviews SET status='completed', ended_at=? WHERE user_id=? AND status='in_progress'").bind(now, session.uid).run();
      await env.DB.prepare(
        `INSERT INTO interviews (id, user_id, user_name, level, goal, topic_type, subject, judge_id, question_limit, current_index, status, summary, camera_notes_json, duration_sec, started_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'in_progress', '', '[]', 0, ?)`
      ).bind(id, session.uid, String(u?.display_name || ''), String(u?.level || 'college'), String(u?.goal || 'IIT'), String(b.topicType || 'general'), String(b.subject || ''), String(b.judgeId || 'judge_male'), b.questionLimit ?? null, now).run();
      return json({ id, startedAt: now });
    }

    if (sub.startsWith('interviews/') && !sub.endsWith('/turns') && method === 'PUT') {
      const intId = sub.split('/')[1];
      const { currentIndex, summary, cameraNotes, durationSec, status } = (await request.json()) as Record<string, unknown>;
      const existing = await env.DB.prepare('SELECT * FROM interviews WHERE id = ? AND user_id = ?').bind(intId, session.uid).first<Record<string, unknown>>();
      if (!existing) return json({ error: 'NOT_FOUND' }, 404);
      await env.DB.prepare(
        'UPDATE interviews SET current_index=?, summary=?, camera_notes_json=?, duration_sec=?, status=?, ended_at=? WHERE id=?'
      ).bind(
        currentIndex !== undefined ? Number(currentIndex) : Number(existing.current_index),
        summary !== undefined ? String(summary) : String(existing.summary),
        cameraNotes !== undefined ? JSON.stringify(cameraNotes) : String(existing.camera_notes_json),
        durationSec !== undefined ? Number(durationSec) : Number(existing.duration_sec),
        status || String(existing.status),
        status === 'completed' ? new Date().toISOString() : String(existing.ended_at || ''),
        intId
      ).run();
      return json({ ok: true });
    }

    if (sub.startsWith('interviews/') && sub.endsWith('/turns') && method === 'POST') {
      const intId = sub.split('/')[1];
      const t = (await request.json()) as Record<string, unknown>;
      const id = String(t.id || uid('trn'));
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT OR REPLACE INTO turns (id, interview_id, user_id, turn_index, question_text, student_answer, is_follow_up, used_hint, typed_fallback, skipped, duration_sec, wpm, pause_count, filler_counts_json, eval_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, intId, session.uid, Number(t.turnIndex) || 0, String(t.questionText || ''), String(t.studentAnswer || ''), t.isFollowUp ? 1 : 0, t.usedHint ? 1 : 0, t.typedFallback ? 1 : 0, t.skipped ? 1 : 0, Number(t.durationSec) || 0, Number(t.wpm) || 0, Number(t.pauseCount) || 0, JSON.stringify(t.fillerCounts || {}), t.evalJson ? JSON.stringify(t.evalJson) : '', now).run();
      await env.DB.prepare('UPDATE interviews SET current_index=?, duration_sec=? WHERE id=? AND user_id=?')
        .bind((Number(t.turnIndex) || 0) + 1, Number(t.totalElapsedSec) || 0, intId, session.uid)
        .run();
      await env.DB.prepare('UPDATE users SET last_practice_at=?, last_active_date=? WHERE id=?').bind(now, todayISO(), session.uid).run();
      return json({ id });
    }

    if (sub.startsWith('turns/') && sub.endsWith('/eval') && method === 'PUT') {
      const turnId = sub.split('/')[1];
      const body = (await request.json()) as { evalJson?: unknown };
      await env.DB.prepare('UPDATE turns SET eval_json = ? WHERE id = ? AND user_id = ?')
        .bind(JSON.stringify(body?.evalJson || {}), turnId, session.uid)
        .run();
      return json({ ok: true });
    }

    if (sub === 'reports' && method === 'POST') {
      if (session.role !== 'student') return json({ error: 'FORBIDDEN' }, 403);
      const r = (await request.json()) as Record<string, unknown>;
      const id = String(r.id || uid('rep'));
      const now = new Date().toISOString();
      const u = await env.DB.prepare('SELECT display_name, level, goal FROM users WHERE id=?').bind(session.uid).first<Record<string, unknown>>();
      await env.DB.prepare(
        `INSERT OR REPLACE INTO reports (id, interview_id, user_id, user_name, level, goal, topic_type, subject, overall_score, scores_json, mistakes_json, filler_words_json, wpm, pauses, avg_answer_words, vocab_variety, strengths_json, weaknesses_json, tips_json, model_answers_json, coach_summary, web_coach_advice, web_coach_sources_json, next_practice_json, shared_with_teacher, previous_score, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        String(r.interviewId),
        session.uid,
        String(u?.display_name || ''),
        String(r.level || u?.level || 'college'),
        String(r.goal || u?.goal || 'IIT'),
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
      ).run();
      await env.DB.prepare("UPDATE interviews SET status='completed', report_id=?, ended_at=? WHERE id=? AND user_id=?")
        .bind(id, now, String(r.interviewId), session.uid)
        .run();

      const turnCount = await env.DB.prepare('SELECT COUNT(*) as c FROM turns WHERE interview_id = ?')
        .bind(String(r.interviewId))
        .first<{ c: number }>();
      const sc = (r.scores as Record<string, number>) || {};
      const badges = ['first_interview'];
      if (Number(sc.grammar) >= 8) badges.push('grammar_hero');
      if (Number(sc.fluency) >= 8) badges.push('fluent_speaker');
      if (Number(sc.confidence) >= 8) badges.push('confidence_star');
      if (Number(r.overallScore) >= 85) badges.push('interview_ready');
      if (r.previousScore !== undefined && Number(r.overallScore) - Number(r.previousScore) >= 10) badges.push('comeback_kid');
      if ((turnCount?.c || 0) >= 20) badges.push('marathon');

      const xpGain = 60 + (Number(r.overallScore) >= 80 ? 25 : 0);
      await applyStreakAndXp(env, session.uid, xpGain, badges);

      const updatedUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(session.uid).first<Record<string, unknown>>();
      const savedRep = await env.DB.prepare('SELECT * FROM reports WHERE id = ?').bind(id).first<Record<string, unknown>>();
      return json({
        report: savedRep ? mapReportRow(savedRep) : null,
        user: updatedUser ? await mapUserRow(env, updatedUser) : null,
        xpGain,
      });
    }

    if (sub.startsWith('reports/') && sub.endsWith('/share') && method === 'PUT') {
      const repId = sub.split('/')[1];
      await env.DB.prepare('UPDATE reports SET shared_with_teacher = 1 WHERE id = ? AND user_id = ?').bind(repId, session.uid).run();
      return json({ ok: true });
    }

    if (sub === 'quiz-attempts' && method === 'POST') {
      if (session.role !== 'student') return json({ error: 'FORBIDDEN' }, 403);
      const a = (await request.json()) as Record<string, unknown>;
      const u = await env.DB.prepare('SELECT display_name, level FROM users WHERE id = ?').bind(session.uid).first<Record<string, unknown>>();
      const id = uid('qa');
      const now = new Date().toISOString();
      const score = Number(a.score) || 0;
      const total = Number(a.total) || 1;
      const accuracy = Math.round((score / total) * 100);
      await env.DB.prepare(
        `INSERT INTO quiz_attempts (id, quiz_id, quiz_title, user_id, user_name, level, is_daily, score, total, accuracy, answers_json, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, String(a.quizId), String(a.quizTitle || 'Quiz'), session.uid, String(u?.display_name || ''), String(u?.level || 'college'), a.isDaily ? 1 : 0, score, total, accuracy, JSON.stringify(a.answers || []), now).run();
      const xpGain = (a.isDaily ? 40 : 35) + (accuracy === 100 ? 20 : 0);
      await applyStreakAndXp(env, session.uid, xpGain, accuracy >= 90 ? ['quiz_master'] : []);
      const updatedUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(session.uid).first<Record<string, unknown>>();
      return json({ id, accuracy, xpGain, user: updatedUser ? await mapUserRow(env, updatedUser) : null });
    }

    if (sub === 'grammar-progress' && method === 'PUT') {
      if (session.role !== 'student') return json({ error: 'FORBIDDEN' }, 403);
      const { topic, fixedCount, attemptCount, masteryPct, pendingMistakes, nextReviewDate } = (await request.json()) as Record<string, unknown>;
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO grammar_progress (id, user_id, topic, fixed_count, attempt_count, mastery_pct, pending_mistakes_json, next_review_date, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, topic) DO UPDATE SET
           fixed_count = excluded.fixed_count,
           attempt_count = excluded.attempt_count,
           mastery_pct = excluded.mastery_pct,
           pending_mistakes_json = excluded.pending_mistakes_json,
           next_review_date = excluded.next_review_date,
           updated_at = excluded.updated_at`
      ).bind(
        uid('gp'),
        session.uid,
        String(topic || 'grammar'),
        Number(fixedCount) || 0,
        Number(attemptCount) || 0,
        Math.min(100, Math.max(0, Number(masteryPct) || 0)),
        JSON.stringify(pendingMistakes || []),
        String(nextReviewDate || ''),
        now
      ).run();
      return json({ ok: true });
    }

    if (sub.startsWith('notes/') && sub.endsWith('/read') && method === 'PUT') {
      const noteId = sub.split('/')[1];
      await env.DB.prepare('UPDATE notes SET read = 1 WHERE id = ? AND to_user_id = ?').bind(noteId, session.uid).run();
      return json({ ok: true });
    }

    // --- Admin routes ---
    if (sub.startsWith('admin/')) {
      if (session.role !== 'admin') return json({ error: 'FORBIDDEN' }, 403);

      if (sub === 'admin/overview' && method === 'GET') {
        const { results: userRows } = await env.DB.prepare("SELECT * FROM users WHERE role = 'student' ORDER BY created_at DESC").all();
        const users = await Promise.all(userRows.map((u) => mapUserRow(env, u)));
        const { results: reportRows } = await env.DB.prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT 500').all();
        const { results: attemptRows } = await env.DB.prepare('SELECT * FROM quiz_attempts ORDER BY completed_at DESC LIMIT 500').all();
        const { results: quizRows } = await env.DB.prepare('SELECT * FROM quizzes ORDER BY updated_at DESC').all();
        const { results: cqRows } = await env.DB.prepare('SELECT * FROM custom_questions ORDER BY created_at DESC').all();
        return json({
          users,
          reports: reportRows.map(mapReportRow),
          attempts: attemptRows.map(mapAttemptRow),
          quizzes: quizRows.map(mapQuizRow),
          customQuestions: cqRows.map(mapCustomQuestionRow),
          settings: await getSettingsMap(env),
        });
      }

      if (sub === 'admin/quizzes' && method === 'POST') {
        const q = (await request.json()) as Record<string, unknown>;
        const id = String(q.id || uid('quiz'));
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT OR REPLACE INTO quizzes (id, title, level, topic, due_date, audience_type, assigned_ids_json, questions_json, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(id, String(q.title), String(q.level || 'all'), String(q.topic || 'Grammar'), String(q.dueDate || ''), String(q.audienceType || 'all'), JSON.stringify(q.assignedStudentIds || []), JSON.stringify(q.questions || []), String(q.status || 'draft'), String(q.createdAt || now), now).run();
        return json({ id });
      }

      if (sub.startsWith('admin/quizzes/') && method === 'DELETE') {
        await env.DB.prepare('DELETE FROM quizzes WHERE id = ?').bind(sub.split('/')[2]).run();
        return json({ ok: true });
      }

      if (sub === 'admin/custom-questions' && method === 'POST') {
        const q = (await request.json()) as Record<string, unknown>;
        const id = String(q.id || uid('cq'));
        await env.DB.prepare(
          `INSERT OR REPLACE INTO custom_questions (id, level, topic_type, subject, question, follow_up, ideal_note, active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(id, String(q.level || 'all'), String(q.topicType || 'general'), String(q.subject || 'General'), String(q.question), String(q.followUp || ''), String(q.idealNote || ''), q.active === false ? 0 : 1, String(q.createdAt || new Date().toISOString())).run();
        return json({ id });
      }

      if (sub.startsWith('admin/custom-questions/') && method === 'DELETE') {
        await env.DB.prepare('DELETE FROM custom_questions WHERE id = ?').bind(sub.split('/')[2]).run();
        return json({ ok: true });
      }

      if (sub === 'admin/notes' && method === 'POST') {
        const { toUserId, message } = (await request.json()) as { toUserId?: string; message?: string };
        if (!toUserId || !String(message || '').trim()) return json({ error: 'INVALID' }, 400);
        const id = uid('note');
        await env.DB.prepare('INSERT INTO notes (id, to_user_id, from_name, message, read, created_at) VALUES (?, ?, ?, ?, 0, ?)')
          .bind(id, String(toUserId), 'Your Teacher', String(message).trim(), new Date().toISOString())
          .run();
        return json({ id });
      }

      if (sub === 'admin/settings' && method === 'PUT') {
        const body = (await request.json()) as Record<string, unknown>;
        const next = { ...(await getSettingsMap(env)), ...body };
        await env.DB.prepare('INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)')
          .bind('app_settings', JSON.stringify(next), new Date().toISOString())
          .run();
        return json({ settings: next });
      }
    }

    return json({ error: 'NOT_FOUND' }, 404);
  } catch (err) {
    console.error('[CF Function Error]', err);
    return json({ error: 'SERVER_ERROR', message: "Can't reach the server, retrying..." }, 500);
  }
}
