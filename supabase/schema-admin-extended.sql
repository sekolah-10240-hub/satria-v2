-- SATRIA Admin Panel - Extended Schema
-- Jalankan selepas schema.sql asas

-- Kemaskini users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS kategori VARCHAR(20) DEFAULT 'guru'
  CHECK (kategori IN ('guru', 'akp', 'pentadbir'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS bahagian VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS telefon VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS emel VARCHAR(255);

-- Waktu Bekerja AKP
CREATE TABLE IF NOT EXISTS work_schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nama_syif VARCHAR(100) NOT NULL,
  masa_masuk TIME NOT NULL,
  masa_keluar TIME NOT NULL,
  waktu_fleksi BOOLEAN DEFAULT FALSE,
  fleksi_minit INTEGER DEFAULT 0,
  hari_bekerja VARCHAR(20)[] DEFAULT ARRAY['Isnin','Selasa','Rabu','Khamis','Jumaat'],
  status VARCHAR(20) DEFAULT 'aktif' CHECK (status IN ('aktif', 'tidak_aktif')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cuti dan Urusan Rasmi
CREATE TABLE IF NOT EXISTS leave_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  jenis VARCHAR(50) NOT NULL CHECK (jenis IN (
    'cuti_rehat_khas', 'cuti_sakit', 'cuti_tanpa_rekod',
    'kursus', 'mesyuarat', 'tugas_rasmi', 'aktiviti_luar', 'lain_lain_urusan'
  )),
  tarikh_mula DATE NOT NULL,
  tarikh_tamat DATE NOT NULL,
  sebab TEXT,
  status VARCHAR(30) DEFAULT 'diluluskan' CHECK (status IN ('menunggu', 'diluluskan', 'ditolak')),
  diluluskan_oleh UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pengumuman
CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tajuk VARCHAR(255) NOT NULL,
  kandungan TEXT NOT NULL,
  jenis VARCHAR(30) DEFAULT 'pengumuman' CHECK (jenis IN ('pengumuman', 'makluman', 'notis')),
  sasaran VARCHAR(30) DEFAULT 'semua' CHECK (sasaran IN ('semua', 'guru', 'akp')),
  status VARCHAR(20) DEFAULT 'aktif' CHECK (status IN ('aktif', 'tidak_aktif')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

ALTER TABLE announcements DROP CONSTRAINT IF EXISTS announcements_sasaran_check;
ALTER TABLE announcements ADD CONSTRAINT announcements_sasaran_check
  CHECK (sasaran IN ('semua', 'guru', 'akp', 'individu'));
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS target_user_id UUID REFERENCES users(id) ON DELETE CASCADE;

-- Backup Log
CREATE TABLE IF NOT EXISTS backup_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nama_fail VARCHAR(255) NOT NULL,
  saiz_bytes BIGINT,
  status VARCHAR(20) DEFAULT 'berjaya' CHECK (status IN ('berjaya', 'gagal', 'sedang_proses')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Kemaskini locations - tambah pejabat
ALTER TABLE locations DROP CONSTRAINT IF EXISTS locations_jenis_lokasi_check;
ALTER TABLE locations ADD CONSTRAINT locations_jenis_lokasi_check
  CHECK (jenis_lokasi IN ('sekolah', 'kelas', 'makmal', 'dewan', 'bilik_guru', 'pejabat', 'lain'));

-- Kemaskini settings
ALTER TABLE settings ADD COLUMN IF NOT EXISTS radius_sekolah INTEGER DEFAULT 100;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS radius_kelas INTEGER DEFAULT 20;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS radius_makmal INTEGER DEFAULT 20;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS radius_dewan INTEGER DEFAULT 50;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS radius_pejabat INTEGER DEFAULT 30;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS gps_min_accuracy INTEGER DEFAULT 50;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS biometric_required BOOLEAN DEFAULT TRUE;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS guru_masa_masuk TIME DEFAULT '07:30:00';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS guru_masa_keluar TIME DEFAULT '13:45:00';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS guru_hari_bekerja VARCHAR(20)[] DEFAULT ARRAY['Isnin','Selasa','Rabu','Khamis','Jumaat'];
-- Waktu bekerja AKP (tetap, tanpa shift)
ALTER TABLE settings ADD COLUMN IF NOT EXISTS akp_masa_masuk TIME DEFAULT '08:00:00';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS akp_masa_keluar TIME DEFAULT '17:00:00';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS akp_hari_bekerja VARCHAR(20)[] DEFAULT ARRAY['Isnin','Selasa','Rabu','Khamis','Jumaat'];

-- Kemaskini devices
ALTER TABLE devices ADD COLUMN IF NOT EXISTS os VARCHAR(100);
ALTER TABLE devices ADD COLUMN IF NOT EXISTS device_type VARCHAR(50);

-- RLS untuk jadual baru
ALTER TABLE work_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_all_work_schedules" ON work_schedules;
DROP POLICY IF EXISTS "anon_all_leave" ON leave_records;
DROP POLICY IF EXISTS "anon_all_announcements" ON announcements;
DROP POLICY IF EXISTS "anon_all_backup" ON backup_logs;

-- work_schedules: admin read/write, user read own
CREATE POLICY "work_schedules_admin_all" ON work_schedules FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
) WITH CHECK (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "work_schedules_read_own" ON work_schedules FOR SELECT USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- leave_records: admin read/write, user read/write own
CREATE POLICY "leave_records_admin_all" ON leave_records FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
) WITH CHECK (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "leave_records_own_all" ON leave_records FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- announcements: admin read/write, authenticated read
CREATE POLICY "announcements_admin_all" ON announcements FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
) WITH CHECK (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "announcements_read" ON announcements FOR SELECT USING (true);

-- backup_logs: admin only
CREATE POLICY "backup_logs_admin_all" ON backup_logs FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
) WITH CHECK (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Sample AKP user
INSERT INTO users (nama, no_kp, jawatan, role, kategori, status, bahagian)
VALUES ('Ali AKP', '900101015432', 'Pembantu Tadbir', 'guru', 'akp', 'aktif', 'Pejabat')
ON CONFLICT (no_kp) DO NOTHING;

-- AKP tidak perlukan shift - guna waktu tetap dari settings table
-- Tiada work_schedules untuk AKP
