-- SATRIA: Had 1 punch setiap jenis sehari (masuk/keluar)
-- Jalankan di Supabase SQL Editor pada pangkalan data sedia ada

-- Buang rekod berganda (kekalkan yang paling awal)
DELETE FROM attendance a
USING attendance b
WHERE a.user_id = b.user_id
  AND a.tarikh = b.tarikh
  AND a.punch_type = b.punch_type
  AND a.created_at > b.created_at;

CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_user_date_punch
  ON attendance (user_id, tarikh, punch_type);
