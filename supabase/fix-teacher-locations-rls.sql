-- Fix RLS policies untuk teacher_locations
-- Allow authenticated users to upsert their own location

-- Drop existing policies
DROP POLICY IF EXISTS "teacher_locations_admin_read" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_read_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_update_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_upsert_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_admin_delete" ON teacher_locations;

-- Create new policies yang lebih permissive
-- Admin boleh baca semua
CREATE POLICY "teacher_locations_admin_read" ON teacher_locations FOR SELECT
USING (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'));

-- Guru boleh baca sendiri
CREATE POLICY "teacher_locations_read_own" ON teacher_locations FOR SELECT
USING (user_id = auth.uid());

-- Guru boleh insert/update sendiri (untuk upsert)
CREATE POLICY "teacher_locations_upsert_own" ON teacher_locations FOR ALL
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- Admin boleh delete
CREATE POLICY "teacher_locations_admin_delete" ON teacher_locations FOR DELETE
USING (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'));
