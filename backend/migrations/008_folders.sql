
BEGIN;

CREATE TABLE IF NOT EXISTS folders (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  owner_id   TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_folders_owner_name
  ON folders(owner_id, name);

ALTER TABLE files
  ADD COLUMN IF NOT EXISTS folder_id TEXT
  REFERENCES folders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_files_folder_id
  ON files(folder_id);

COMMIT;