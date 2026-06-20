-- SATRIA: Buang jenis punch kelas (hanya masuk/keluar sekolah)
-- Jalankan di Supabase SQL Editor pada pangkalan data sedia ada

DELETE FROM attendance
WHERE punch_type IN ('masuk_kelas', 'keluar_kelas');

ALTER TABLE attendance DROP CONSTRAINT IF EXISTS attendance_punch_type_check;
ALTER TABLE attendance ADD CONSTRAINT attendance_punch_type_check
  CHECK (punch_type IN ('masuk_sekolah', 'keluar_sekolah'));
