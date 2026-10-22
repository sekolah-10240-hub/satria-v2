-- One-time setup for an existing admin account after admin-password-auth.sql.
-- Replace both values with this account's 12-digit No. KP and a unique password
-- of at least 12 characters. Run privately in Supabase SQL Editor; do not commit
-- real values or share query history/screenshots containing the password.
SET satria.admin_no_kp = 'REPLACE_WITH_12_DIGIT_NO_KP';
SET satria.admin_password = 'REPLACE_WITH_A_UNIQUE_PASSWORD_12_CHARACTERS_OR_MORE';

BEGIN;
SET LOCAL search_path TO public, extensions;
DO $$
DECLARE
  target_no_kp text := current_setting('satria.admin_no_kp', true);
  target_password text := current_setting('satria.admin_password', true);
  changed integer;
BEGIN
  IF target_no_kp IS NULL OR target_no_kp !~ '^[0-9]{12}$'
    OR target_password IS NULL OR target_password LIKE 'REPLACE_WITH_%'
    OR length(target_password) < 12 OR length(target_password) > 1024 THEN
    RAISE EXCEPTION 'Gantikan No. KP dan kata laluan dengan nilai sebenar yang sah.';
  END IF;
  INSERT INTO public.admin_credentials(user_id,password_hash)
    SELECT id,crypt(target_password,gen_salt('bf',12))
      FROM public.users
     WHERE no_kp=target_no_kp AND status='aktif'
       AND role IN ('admin','admin_school','school_admin','super_admin')
    ON CONFLICT (user_id) DO UPDATE SET password_hash=excluded.password_hash,updated_at=now();
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'Akaun admin aktif tidak ditemui atau No. KP bukan unik; tiada perubahan dibuat.'; END IF;
END $$;
COMMIT;
