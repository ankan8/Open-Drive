CREATE INDEX IF NOT EXISTS idx_files_owner ON files(owner_id);
CREATE INDEX IF NOT EXISTS idx_files_filename_lower ON files((lower(filename)));
CREATE INDEX IF NOT EXISTS idx_files_mime ON files(declared_mime);
CREATE INDEX IF NOT EXISTS idx_files_created_at ON files(created_at);
CREATE INDEX IF NOT EXISTS idx_files_size ON files(size);
CREATE INDEX IF NOT EXISTS idx_contents_mime ON contents(mime);