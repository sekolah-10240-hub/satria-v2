-- Fix RLS policies untuk teacher_locations (Version 2)
-- Allow all authenticated users to upsert location

-- Drop existing policies
DROP POLICY IF EXISTS "teacher_locations_admin_read" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_read_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_update_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_upsert_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_admin_delete" ON teacher_locations;

-- Create new policies yang sangat permissive
-- Allow all authenticated users untuk upsert (tanpa check user_id)
CREATE POLICY "teacher_locations_authenticated_upsert" ON teacher_locations FOR ALL
USING (auth.role() = 'authenticated')
WITH CHECK (auth.role() = 'authenticated');

-- Admin boleh baca semua
CREATE POLICY "teacher_locations_admin_read" ON teacher_locations FOR SELECT
USING (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'));

-- Guru boleh baca sendiri
CREATE POLICY "teacher_locations_read_own" ON teacher_locations FOR SELECT
USING (user_id = auth.uid());

-- Admin boleh delete
CREATE POLICY "teacher_locations_admin_delete" ON teacher_locations FOR DELETE
USING (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'));
