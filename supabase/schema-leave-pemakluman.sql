-- SATRIA: Cuti & tugas rasmi sebagai pemakluman (tanpa kelulusan)
-- Jalankan di Supabase SQL Editor

UPDATE leave_records
SET status = 'pemakluman'
WHERE status IN ('menunggu', 'diluluskan', 'ditolak');

ALTER TABLE leave_records DROP CONSTRAINT IF EXISTS leave_records_status_check;
ALTER TABLE leave_records ALTER COLUMN status SET DEFAULT 'pemakluman';
ALTER TABLE leave_records ADD CONSTRAINT leave_records_status_check
  CHECK (status IN ('pemakluman'));
