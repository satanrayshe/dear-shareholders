CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  filing_no BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
  login TEXT NOT NULL,
  login_lower TEXT NOT NULL,
  display_name TEXT NOT NULL,
  total INTEGER NOT NULL,
  headline TEXT NOT NULL,
  stats JSONB NOT NULL,
  letter JSONB NOT NULL,
  writer TEXT NOT NULL,
  draft_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX reports_login_idx ON reports (login_lower, created_at DESC);
CREATE INDEX reports_created_idx ON reports (created_at DESC);
