-- Repair legacy SATRIA school ownership after multi-school migration.
-- First run the read-only diagnostics below. Then set the two reviewed values
-- and run the transaction block. This relinks rows; it does not delete data.
-- Run only after verifying the school UUID from public.schools and making a backup.

-- 1) DIAGNOSTICS (read-only): inspect school IDs, settings, and admin accounts.
SELECT id, name, normalized_name, status FROM public.schools ORDER BY created_at;
SELECT id, school_name, school_id, created_at FROM public.settings ORDER BY created_at;
SELECT id, nama, no_kp, role, status, school_id FROM public.users
 WHERE role IN ('admin', 'system_admin', 'super_admin') ORDER BY created_at;

-- 2) TARGETED REPAIR for the IDs visible in the owner's screenshot.
-- School UUID f69a... is the existing SATRIA tenant; user UUID 387d... is
-- Admin SATRIA (No. KP ending 5432). This changes only that user's role/link
-- and the school_id of that user's related records. It does not move every
-- school or overwrite other school administrators.
BEGIN;
DO $$
DECLARE
  satria_school_id constant uuid := 'f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';
  satria_admin_id constant uuid := '387d7535-e7bf-47ad-8ee7-78b1ff143852';
  changed integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id=satria_school_id AND status='active') THEN
    RAISE EXCEPTION 'Sekolah SATRIA tidak ditemui atau bukan active. Semak UUID sekolah sebelum meneruskan.';
  END IF;
  UPDATE public.users
     SET role='system_admin', school_id=satria_school_id
   WHERE id=satria_admin_id
     AND no_kp='800101015432'
     AND role IN ('admin','system_admin');
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Akaun sasaran tidak sepadan dengan UUID/No. KP yang disemak; tiada pembaikan diteruskan.';
  END IF;
  UPDATE public.sessions SET school_id=satria_school_id WHERE user_id=satria_admin_id;
END $$;
COMMIT;

-- After the targeted repair, existing SATRIA data should already be attached
-- to this school UUID by migrate-multi-school-backfill.sql. Verify counts:
SELECT 'users' AS table_name, count(*) FROM public.users WHERE school_id='f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea'
UNION ALL SELECT 'attendance', count(*) FROM public.attendance WHERE school_id='f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea'
UNION ALL SELECT 'settings', count(*) FROM public.settings WHERE school_id='f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';

-- Read-only integrity check: count attendance by its own tenant and by the
-- tenant of the linked user. Mismatches can make dashboard joins look empty.
SELECT
  count(*) AS attendance_rows_for_satria,
  count(*) FILTER (WHERE u.id IS NULL) AS rows_without_user,
  count(*) FILTER (WHERE u.id IS NOT NULL AND u.school_id IS DISTINCT FROM a.school_id) AS rows_with_school_mismatch,
  count(*) FILTER (WHERE u.school_id='f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea') AS rows_linked_to_satria_users
FROM public.attendance a
LEFT JOIN public.users u ON u.id=a.user_id
WHERE a.school_id='f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';

-- Confirm the account and current school mapping after repair.
SELECT u.id, u.nama, u.role, u.school_id, s.name AS school_name, s.status AS school_status
FROM public.users u LEFT JOIN public.schools s ON s.id=u.school_id
WHERE u.id='387d7535-e7bf-47ad-8ee7-78b1ff143852';
