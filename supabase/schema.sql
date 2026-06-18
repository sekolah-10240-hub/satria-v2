-- SATRIA: Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran
-- Supabase Database Schema

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- USERS TABLE
-- ============================================
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nama VARCHAR(255) NOT NULL,
  no_kp VARCHAR(12) UNIQUE NOT NULL,
  jawatan VARCHAR(255),
  role VARCHAR(20) NOT NULL DEFAULT 'guru' CHECK (role IN ('admin', 'guru')),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'tidak_aktif')),
  avatar_url TEXT,
  jabatan VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_no_kp ON users(no_kp);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_status ON users(status);

-- ============================================
-- DEVICES TABLE
-- ============================================
CREATE TABLE devices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id VARCHAR(255) NOT NULL,
  device_name VARCHAR(255),
  browser VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'tidak_aktif')),
  last_used_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, device_id)
);

CREATE INDEX idx_devices_user_id ON devices(user_id);
CREATE INDEX idx_devices_device_id ON devices(device_id);

-- ============================================
-- BIOMETRIC CREDENTIALS TABLE
-- ============================================
CREATE TABLE biometric_credentials (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  counter BIGINT DEFAULT 0,
  device_id VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_biometric_user_id ON biometric_credentials(user_id);

-- ============================================
-- LOCATIONS TABLE
-- ============================================
CREATE TABLE locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nama_lokasi VARCHAR(255) NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  radius_meter INTEGER NOT NULL DEFAULT 100,
  jenis_lokasi VARCHAR(50) NOT NULL CHECK (jenis_lokasi IN ('sekolah', 'kelas', 'makmal', 'dewan', 'bilik_guru', 'lain')),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'tidak_aktif')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_locations_status ON locations(status);
CREATE INDEX idx_locations_jenis ON locations(jenis_lokasi);

-- ============================================
-- ATTENDANCE TABLE
-- ============================================
CREATE TABLE attendance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tarikh DATE NOT NULL DEFAULT CURRENT_DATE,
  masa TIME NOT NULL DEFAULT CURRENT_TIME,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  accuracy DOUBLE PRECISION,
  distance DOUBLE PRECISION,
  lokasi VARCHAR(255),
  location_id UUID REFERENCES locations(id),
  punch_type VARCHAR(30) NOT NULL CHECK (punch_type IN (
    'masuk_sekolah', 'keluar_sekolah', 'masuk_kelas', 'keluar_kelas'
  )),
  status VARCHAR(30) NOT NULL DEFAULT 'hadir' CHECK (status IN (
    'hadir', 'lewat', 'luar_radius', 'menunggu_pengesahan', 'ditolak'
  )),
  selfie_url TEXT,
  device_id VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_attendance_user_id ON attendance(user_id);
CREATE INDEX idx_attendance_tarikh ON attendance(tarikh);
CREATE INDEX idx_attendance_punch_type ON attendance(punch_type);
CREATE INDEX idx_attendance_status ON attendance(status);
CREATE UNIQUE INDEX idx_attendance_user_date_punch ON attendance(user_id, tarikh, punch_type);

-- ============================================
-- EMERGENCY REQUESTS TABLE
-- ============================================
CREATE TABLE emergency_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sebab TEXT NOT NULL,
  selfie_url TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  accuracy DOUBLE PRECISION,
  punch_type VARCHAR(30),
  status VARCHAR(30) NOT NULL DEFAULT 'menunggu_pengesahan' CHECK (status IN (
    'menunggu_pengesahan', 'diluluskan', 'ditolak'
  )),
  ulasan_admin TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_emergency_user_id ON emergency_requests(user_id);
CREATE INDEX idx_emergency_status ON emergency_requests(status);

-- ============================================
-- AUDIT LOGS TABLE
-- ============================================
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  aktiviti VARCHAR(255) NOT NULL,
  ip_address VARCHAR(45),
  browser VARCHAR(255),
  device VARCHAR(255),
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_created_at ON audit_logs(created_at);

-- ============================================
-- SETTINGS TABLE
-- ============================================
CREATE TABLE settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  school_name VARCHAR(255) DEFAULT 'Sekolah SATRIA',
  school_logo TEXT,
  satria_logo TEXT,
  primary_color VARCHAR(7) DEFAULT '#184D47',
  gps_required BOOLEAN DEFAULT TRUE,
  selfie_required BOOLEAN DEFAULT TRUE,
  max_devices_per_user INTEGER DEFAULT 1,
  late_threshold_minutes INTEGER DEFAULT 15,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- NOTIFICATIONS TABLE
-- ============================================
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(50) NOT NULL,
  read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(read);

-- ============================================
-- SESSIONS TABLE
-- ============================================
CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id VARCHAR(255) NOT NULL,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_sessions_token ON sessions(token);
CREATE INDEX idx_sessions_user_id ON sessions(user_id);

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE emergency_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

-- Public read for settings (school branding)
CREATE POLICY "settings_read_all" ON settings FOR SELECT USING (true);
CREATE POLICY "settings_admin_write" ON settings FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Users: read own profile, admin read all
CREATE POLICY "users_read_own" ON users FOR SELECT USING (
  id = auth.uid() OR EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin')
);
CREATE POLICY "users_admin_write" ON users FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Locations: all authenticated can read active, admin can write
CREATE POLICY "locations_read" ON locations FOR SELECT USING (status = 'aktif' OR EXISTS (
  SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
));
CREATE POLICY "locations_admin_write" ON locations FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Attendance: own records + admin all
CREATE POLICY "attendance_read" ON attendance FOR SELECT USING (
  user_id = auth.uid() OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "attendance_insert_own" ON attendance FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "attendance_admin_write" ON attendance FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Devices: own devices + admin all
CREATE POLICY "devices_read" ON devices FOR SELECT USING (
  user_id = auth.uid() OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "devices_insert_own" ON devices FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "devices_admin_write" ON devices FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Emergency requests
CREATE POLICY "emergency_read" ON emergency_requests FOR SELECT USING (
  user_id = auth.uid() OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "emergency_insert_own" ON emergency_requests FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "emergency_admin_write" ON emergency_requests FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Notifications: own only
CREATE POLICY "notifications_own" ON notifications FOR ALL USING (user_id = auth.uid());

-- Audit logs: admin only
CREATE POLICY "audit_admin" ON audit_logs FOR ALL USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Biometric credentials: own only
CREATE POLICY "biometric_own" ON biometric_credentials FOR ALL USING (user_id = auth.uid());

-- ============================================
-- FUNCTIONS
-- ============================================

-- Auto update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER locations_updated_at BEFORE UPDATE ON locations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER settings_updated_at BEFORE UPDATE ON settings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Haversine distance function (meters)
CREATE OR REPLACE FUNCTION calculate_distance(
  lat1 DOUBLE PRECISION, lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION, lon2 DOUBLE PRECISION
) RETURNS DOUBLE PRECISION AS $$
DECLARE
  R CONSTANT DOUBLE PRECISION := 6371000;
  dlat DOUBLE PRECISION;
  dlon DOUBLE PRECISION;
  a DOUBLE PRECISION;
  c DOUBLE PRECISION;
BEGIN
  dlat := RADIANS(lat2 - lat1);
  dlon := RADIANS(lon2 - lon1);
  a := SIN(dlat/2) * SIN(dlat/2) +
       COS(RADIANS(lat1)) * COS(RADIANS(lat2)) *
       SIN(dlon/2) * SIN(dlon/2);
  c := 2 * ATAN2(SQRT(a), SQRT(1-a));
  RETURN R * c;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================
-- STORAGE BUCKETS
-- ============================================
-- Run in Supabase Dashboard > Storage:
-- CREATE BUCKET selfies (public: false)
-- CREATE BUCKET avatars (public: true)
-- CREATE BUCKET logos (public: true)

-- ============================================
-- SEED DATA
-- ============================================
INSERT INTO settings (school_name, primary_color, gps_required, selfie_required, max_devices_per_user)
VALUES ('Sekolah Menengah SATRIA', '#184D47', true, true, 1);

-- Default admin (No KP: 800101015432)
INSERT INTO users (nama, no_kp, jawatan, role, status)
VALUES ('Admin SATRIA', '800101015432', 'Pentadbir Sistem', 'admin', 'aktif');

-- Sample teacher (No KP: 850505055678)
INSERT INTO users (nama, no_kp, jawatan, role, status, jabatan)
VALUES ('Cikgu Ahmad', '850505055678', 'Guru Matematik', 'guru', 'aktif', 'Matematik');

-- Sample school location
INSERT INTO locations (nama_lokasi, latitude, longitude, radius_meter, jenis_lokasi, status)
VALUES ('Sekolah Menengah SATRIA', 3.1390, 101.6869, 100, 'sekolah', 'aktif');
