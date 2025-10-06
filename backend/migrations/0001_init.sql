-- Create core table: files
CREATE TABLE IF NOT EXISTS files (
  id             TEXT PRIMARY KEY,
  owner_id       TEXT NOT NULL,
  filename       TEXT NOT NULL,
  declared_mime  TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes     BIGINT NOT NULL DEFAULT 0,
  visibility     TEXT NOT NULL DEFAULT 'private',
  share_token    TEXT,
  download_count BIGINT NOT NULL DEFAULT 0,
  created_at     TIMESTAMP NOT NULL DEFAULT NOW()
);