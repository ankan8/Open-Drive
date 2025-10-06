UPDATE files SET download_count = 0 WHERE download_count IS NULL;

ALTER TABLE files
  ALTER COLUMN download_count SET DEFAULT 0;

ALTER TABLE files
  ALTER COLUMN download_count SET NOT NULL;