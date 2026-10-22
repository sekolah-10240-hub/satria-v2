-- Rename the existing SATRIA tenant to SMK Semop.
-- This changes only the school and its linked settings labels. It does not
-- move, delete, or rewrite users, attendance, leave, GPS, or other records.
-- The school UUID below is the legacy tenant UUID verified in the project
-- diagnostics: f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea.

-- Read-only preview: confirm the target and current linked row counts first.
SELECT s.id, s.name, s.normalized_name, s.status,
       (SELECT count(*) FROM public.users u WHERE u.school_id=s.id) AS users,
       (SELECT count(*) FROM public.attendance a WHERE a.school_id=s.id) AS attendance,
       (SELECT count(*) FROM public.settings x WHERE x.school_id=s.id) AS settings
FROM public.schools s
WHERE s.id='f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';

-- Run after confirming the preview points to the original SATRIA tenant.
BEGIN;
DO $$
DECLARE
  legacy_school_id constant uuid := 'f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';
  target_name constant text := 'SMK Semop';
  target_normalized constant text := 'smk semop';
  school_rows integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.schools
    WHERE id=legacy_school_id AND status='active'
  ) THEN
    RAISE EXCEPTION 'Tenant SATRIA asal tidak ditemui/aktif. Tiada perubahan dibuat.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.schools
    WHERE normalized_name=target_normalized AND id<>legacy_school_id
  ) THEN
    RAISE EXCEPTION 'SMK Semop sudah wujud sebagai tenant lain. Semak pendua dahulu; tiada perubahan dibuat.';
  END IF;

  UPDATE public.schools
     SET name=target_name,
         normalized_name=target_normalized,
         updated_at=now()
   WHERE id=legacy_school_id;
  GET DIAGNOSTICS school_rows = ROW_COUNT;
  IF school_rows <> 1 THEN
    RAISE EXCEPTION 'Tidak dapat mengesahkan satu rekod sekolah sasaran.';
  END IF;

  UPDATE public.settings
     SET school_name=target_name
   WHERE school_id=legacy_school_id
     AND school_name IS DISTINCT FROM target_name;
END $$;
COMMIT;

-- Verify: same UUID and row counts should remain; only the display name changes.
SELECT s.id, s.name, s.normalized_name, s.status,
       (SELECT count(*) FROM public.users u WHERE u.school_id=s.id) AS users,
       (SELECT count(*) FROM public.attendance a WHERE a.school_id=s.id) AS attendance,
       (SELECT count(*) FROM public.settings x WHERE x.school_id=s.id) AS settings
FROM public.schools s
WHERE s.id='f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';
