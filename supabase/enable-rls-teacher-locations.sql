-- Enable RLS untuk teacher_locations
-- Enable RLS dan create policies yang lebih simple

-- Enable RLS
ALTER TABLE teacher_locations ENABLE ROW LEVEL SECURITY;

-- Drop existing policies jika ada
DROP POLICY IF EXISTS "teacher_locations_admin_read" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_read_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_update_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_upsert_own" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_admin_delete" ON teacher_locations;
DROP POLICY IF EXISTS "teacher_locations_authenticated_upsert" ON teacher_locations;

-- Create simple policies
-- Allow semua authenticated users untuk semua operations
CREATE POLICY "teacher_locations_authenticated_all" ON teacher_locations FOR ALL
USING (auth.role() = 'authenticated')
WITH CHECK (auth.role() = 'authenticated');
