-- Waktu kerja fleksibel untuk guru dan AKP.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS flexible_workday BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS required_work_hours SMALLINT NOT NULL DEFAULT 8;

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_required_work_hours_check;

ALTER TABLE users
  ADD CONSTRAINT users_required_work_hours_check CHECK (required_work_hours IN (8, 9));
