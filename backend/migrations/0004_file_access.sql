CREATE TABLE IF NOT EXISTS file_access (
  file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (file_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_file_access_user ON file_access (user_id);