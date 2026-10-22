-- Run manually as a database owner after both multi-school migration phases succeed and a backup is verified.
-- Target account selected by the project owner. This script updates that
-- existing account only; it does not create credentials or a new user.
SET satria.bootstrap_super_admin_no_kp = '111111111111';
-- This promotes exactly that existing account. It does not create credentials.
BEGIN;
DO $$
DECLARE target_no_kp text := current_setting('satria.bootstrap_super_admin_no_kp', true);
DECLARE changed integer;
BEGIN
  IF target_no_kp IS NULL OR target_no_kp !~ '^[0-9]{12}$' THEN
    RAISE EXCEPTION 'Set satria.bootstrap_super_admin_no_kp to the reviewed 12-digit No. KP.';
  END IF;
  UPDATE public.users
     SET role='super_admin', school_id=NULL, status='aktif'
   WHERE no_kp=target_no_kp;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Tiada satu rekod sepadan dalam public.users (updated % rows). Pastikan akaun ini sudah didaftarkan dalam SATRIA dengan 12 digit No. KP yang sama, tanpa tanda sempang/ruang, dan semak projek Supabase yang betul. Tiada perubahan dibuat.', changed;
  END IF;
END $$;
COMMIT;
