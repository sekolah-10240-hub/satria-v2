-- Fix RLS untuk leave_records
-- Jalankan dalam Supabase SQL Editor

-- Drop semua policies sedia ada
DROP POLICY IF EXISTS "anon_all_leave" ON leave_records;
DROP POLICY IF EXISTS "leave_records_admin_all" ON leave_records;
DROP POLICY IF EXISTS "leave_records_own_all" ON leave_records;
DROP POLICY IF EXISTS "leave_records_read_own" ON leave_records;
DROP POLICY IF EXISTS "leave_records_insert_own" ON leave_records;

-- Create policies baru yang lebih permissive
-- Admin boleh semua
CREATE POLICY "leave_records_admin_all" ON leave_records FOR ALL 
USING (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'))
WITH CHECK (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'));

-- User boleh insert sendiri (pemakluman)
CREATE POLICY "leave_records_insert_own" ON leave_records FOR INSERT 
WITH CHECK (user_id = auth.uid());

-- User boleh read sendiri
CREATE POLICY "leave_records_read_own" ON leave_records FOR SELECT 
USING (user_id = auth.uid());

-- User boleh update sendiri
CREATE POLICY "leave_records_update_own" ON leave_records FOR UPDATE 
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());
