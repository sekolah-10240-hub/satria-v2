-- SATRIA: RLS Policies untuk Custom Auth (Tanpa Supabase Auth)
-- Jalankan FAIL INI selepas schema.sql jika menggunakan login No KP + WebAuthn
-- NOTA: Untuk production penuh, gunakan Supabase Edge Functions dengan service role

-- Buang polisi lama yang bergantung auth.uid()
DROP POLICY IF EXISTS "settings_read_all" ON settings;
DROP POLICY IF EXISTS "settings_admin_write" ON settings;
DROP POLICY IF EXISTS "users_read_own" ON users;
DROP POLICY IF EXISTS "users_admin_write" ON users;
DROP POLICY IF EXISTS "locations_read" ON locations;
DROP POLICY IF EXISTS "locations_admin_write" ON locations;
DROP POLICY IF EXISTS "attendance_read" ON attendance;
DROP POLICY IF EXISTS "attendance_insert_own" ON attendance;
DROP POLICY IF EXISTS "attendance_admin_write" ON attendance;
DROP POLICY IF EXISTS "devices_read" ON devices;
DROP POLICY IF EXISTS "devices_insert_own" ON devices;
DROP POLICY IF EXISTS "devices_admin_write" ON devices;
DROP POLICY IF EXISTS "emergency_read" ON emergency_requests;
DROP POLICY IF EXISTS "emergency_insert_own" ON emergency_requests;
DROP POLICY IF EXISTS "emergency_admin_write" ON emergency_requests;
DROP POLICY IF EXISTS "notifications_own" ON notifications;
DROP POLICY IF EXISTS "audit_admin" ON audit_logs;
DROP POLICY IF EXISTS "biometric_own" ON biometric_credentials;
DROP POLICY IF EXISTS "announcements_admin_all" ON announcements;
DROP POLICY IF EXISTS "announcements_read" ON announcements;

-- Polisi untuk peranan anon (aplikasi web)
-- Keselamatan diuruskan di peringkat aplikasi + HTTPS + WebAuthn

CREATE POLICY "anon_select_users" ON users FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "anon_insert_users" ON users FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "anon_update_users" ON users FOR UPDATE TO anon, authenticated USING (true);
CREATE POLICY "anon_delete_users" ON users FOR DELETE TO anon, authenticated USING (true);

CREATE POLICY "anon_all_devices" ON devices FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_biometric" ON biometric_credentials FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_locations" ON locations FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_attendance" ON attendance FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_emergency" ON emergency_requests FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_audit" ON audit_logs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_notifications" ON notifications FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_announcements" ON announcements FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_settings" ON settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_sessions" ON sessions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Storage policies (jalankan di Storage > Policies)
-- selfies: authenticated upload, admin read
-- avatars: public read
-- logos: public read
