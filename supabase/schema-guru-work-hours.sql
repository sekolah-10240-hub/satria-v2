-- SATRIA: Waktu bekerja guru (lalai sekolah)
-- Jalankan di Supabase SQL Editor

ALTER TABLE settings ADD COLUMN IF NOT EXISTS guru_masa_masuk TIME DEFAULT '07:30:00';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS guru_masa_keluar TIME DEFAULT '13:45:00';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS guru_hari_bekerja VARCHAR(20)[] DEFAULT ARRAY['Isnin','Selasa','Rabu','Khamis','Jumaat'];

UPDATE settings SET
  guru_masa_masuk = COALESCE(guru_masa_masuk, '07:30:00'),
  guru_masa_keluar = COALESCE(guru_masa_keluar, '13:45:00'),
  guru_hari_bekerja = COALESCE(guru_hari_bekerja, ARRAY['Isnin','Selasa','Rabu','Khamis','Jumaat']);

-- Jadual contoh untuk guru ujian
INSERT INTO work_schedules (user_id, nama_syif, masa_masuk, masa_keluar, waktu_fleksi, fleksi_minit, hari_bekerja)
SELECT id, 'Waktu Standard', '07:30:00', '13:45:00', false, 15,
  ARRAY['Isnin','Selasa','Rabu','Khamis','Jumaat']
FROM users WHERE no_kp = '850505055678'
  AND NOT EXISTS (SELECT 1 FROM work_schedules ws WHERE ws.user_id = users.id);
