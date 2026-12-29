-- Legacy rows stay in their original modules.
CREATE TABLE IF NOT EXISTS momentum_os.work_spaces (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES momentum_os.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
ALTER TABLE momentum_os.products ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.sales ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.leads ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.campaigns ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.promotions ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.prospects ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.interactions ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.jobs ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.projects ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.chapter_sessions ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.content_items ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
ALTER TABLE momentum_os.tasks ADD COLUMN IF NOT EXISTS work_id TEXT REFERENCES momentum_os.work_spaces(id) ON DELETE SET NULL;
