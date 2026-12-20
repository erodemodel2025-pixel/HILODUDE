CREATE INDEX IF NOT EXISTS idx_interviews_user ON interviews(user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_turns_interview ON turns(interview_id, turn_index ASC);

CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_attempts_user ON quiz_attempts(user_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_notes_user ON notes(to_user_id, read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_grammar_user ON grammar_progress(user_id);
