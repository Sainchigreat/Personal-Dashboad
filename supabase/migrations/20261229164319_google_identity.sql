ALTER TABLE momentum_os.users ADD COLUMN IF NOT EXISTS google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique ON momentum_os.users (google_sub);
