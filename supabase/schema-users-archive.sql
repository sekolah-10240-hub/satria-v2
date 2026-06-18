-- SATRIA: Arkib pengguna (soft delete)
-- Jalankan di Supabase SQL Editor

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check
  CHECK (status IN ('aktif', 'tidak_aktif', 'arkib'));

ALTER TABLE users ADD COLUMN IF NOT EXISTS arkib_pada TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS sebab_arkib TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS arkib_oleh UUID REFERENCES users(id);

CREATE INDEX IF NOT EXISTS idx_users_arkib_pada ON users(arkib_pada);
