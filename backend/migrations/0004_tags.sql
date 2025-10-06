CREATE TABLE IF NOT EXISTS file_tags (
  file_id   TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  tag       TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (file_id, tag)
);

CREATE INDEX IF NOT EXISTS idx_file_tags_tag ON file_tags(tag);
CREATE INDEX IF NOT EXISTS idx_file_tags_file ON file_tags(file_id);