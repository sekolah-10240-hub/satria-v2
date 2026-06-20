-- ============================================
-- TEACHER LOCATIONS TABLE
-- ============================================
-- Table untuk store lokasi semasa guru untuk real-time tracking

CREATE TABLE IF NOT EXISTS teacher_locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  accuracy DOUBLE PRECISION,
  status VARCHAR(20) NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'offline', 'in_school', 'out_of_school')),
  last_updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_teacher_locations_user_id ON teacher_locations(user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_locations_status ON teacher_locations(status);
CREATE INDEX IF NOT EXISTS idx_teacher_locations_last_updated ON teacher_locations(last_updated_at);

-- Trigger untuk update last_updated_at
CREATE OR REPLACE FUNCTION update_teacher_location_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.last_updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER teacher_locations_updated_at
BEFORE UPDATE ON teacher_locations
FOR EACH ROW
EXECUTE FUNCTION update_teacher_location_updated_at();

-- Enable RLS
ALTER TABLE teacher_locations ENABLE ROW LEVEL SECURITY;

-- Policy: Admin boleh baca semua, guru boleh baca sendiri
CREATE POLICY "teacher_locations_admin_read" ON teacher_locations FOR SELECT
USING (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'));

CREATE POLICY "teacher_locations_read_own" ON teacher_locations FOR SELECT
USING (user_id = auth.uid());

-- Policy: Guru boleh update lokasi sendiri
CREATE POLICY "teacher_locations_update_own" ON teacher_locations FOR UPDATE
USING (user_id = auth.uid());

CREATE POLICY "teacher_locations_upsert_own" ON teacher_locations FOR INSERT
WITH CHECK (user_id = auth.uid());

-- Policy: Admin boleh delete
CREATE POLICY "teacher_locations_admin_delete" ON teacher_locations FOR DELETE
USING (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'));

COMMENT ON TABLE teacher_locations IS 'Store lokasi semasa guru untuk real-time tracking';
COMMENT ON COLUMN teacher_locations.status IS 'Status guru: online, offline, in_school, out_of_school';
