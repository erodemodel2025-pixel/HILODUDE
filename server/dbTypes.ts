// Shared database interface & idempotent schema definitions
// Used identically by Cloudflare Pages (D1), Vercel (Turso/libSQL), and local dev (file:./data/dev.db).
// Uses ONLY Web-standard TypeScript — zero Node-only imports.

export interface DbPreparedStatement {
  bind(...values: unknown[]): DbPreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

export interface DbClient {
  prepare(query: string): DbPreparedStatement;
  batch?(statements: DbPreparedStatement[]): Promise<unknown[]>;
}

export interface ApiEnv {
  DB?: DbClient;
  GEMINI_API_KEY?: string;
  AUTH_SECRET?: string;
  ADMIN_PASSCODE?: string;
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
  TEXT_MODEL?: string;
  FAST_MODEL?: string;
}

export const APP_VERSION = '2.0.0';

export const SCHEMA_STATEMENTS: string[] = [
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

const initializedDbs = new WeakSet<DbClient>();

export async function ensureSchema(db: DbClient, force = false): Promise<void> {
  if (initializedDbs.has(db) && !force) return;
  const stmts = SCHEMA_STATEMENTS.map((sql) => db.prepare(sql));
  if (typeof db.batch === 'function') {
    await db.batch(stmts);
  } else {
    for (const stmt of stmts) {
      await stmt.run();
    }
  }
  initializedDbs.add(db);
}

export async function listTables(db: DbClient): Promise<string[]> {
  const { results } = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE '_litestream_%' ORDER BY name ASC"
    )
    .all<{ name: string }>();
  return results.map((r) => String(r.name));
}
