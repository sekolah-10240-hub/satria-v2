-- Fix recursive users policies for the custom No. KP login flow.
-- Run this once in the production Supabase SQL Editor.

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_read_own" ON public.users;
DROP POLICY IF EXISTS "users_admin_write" ON public.users;
DROP POLICY IF EXISTS "anon_select_users" ON public.users;
DROP POLICY IF EXISTS "anon_insert_users" ON public.users;
DROP POLICY IF EXISTS "anon_update_users" ON public.users;
DROP POLICY IF EXISTS "anon_delete_users" ON public.users;

-- The application uses custom authentication, so the public client must be
-- able to read the user record before a session exists.
CREATE POLICY "custom_auth_users_read" ON public.users
  FOR SELECT TO anon, authenticated
  USING (true);

-- Admin-panel data management also uses the public Supabase client.
CREATE POLICY "custom_auth_users_insert" ON public.users
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "custom_auth_users_update" ON public.users
  FOR UPDATE TO anon, authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "custom_auth_users_delete" ON public.users
  FOR DELETE TO anon, authenticated
  USING (true);