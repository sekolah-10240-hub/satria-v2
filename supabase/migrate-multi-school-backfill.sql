-- Phase 2 of 2: assign existing SATRIA rows to the original school.
-- Run only after migrate-multi-school.sql completes successfully and after a backup.
-- This file is safe to re-run and does not delete or replace existing records.
BEGIN;
DO $$
DECLARE
  legacy_name text;
  legacy_normalized text;
  legacy_id uuid;
  t text;
BEGIN
  SELECT coalesce((SELECT school_name FROM public.settings ORDER BY created_at LIMIT 1), 'Sekolah SATRIA')
    INTO legacy_name;
  legacy_normalized := lower(regexp_replace(trim(legacy_name), '\s+', ' ', 'g'));
  SELECT id INTO legacy_id FROM public.schools WHERE normalized_name=legacy_normalized;
  IF legacy_id IS NULL THEN
    RAISE EXCEPTION 'Sekolah asal daripada settings tidak dijumpai dalam public.schools. Semak migration fasa 1.';
  END IF;

  UPDATE public.users SET school_id=legacy_id WHERE school_id IS NULL;
  UPDATE public.devices d SET school_id=u.school_id FROM public.users u WHERE d.user_id=u.id AND d.school_id IS NULL;
  UPDATE public.biometric_credentials b SET school_id=u.school_id FROM public.users u WHERE b.user_id=u.id AND b.school_id IS NULL;
  UPDATE public.attendance a SET school_id=u.school_id FROM public.users u WHERE a.user_id=u.id AND a.school_id IS NULL;
  UPDATE public.emergency_requests e SET school_id=u.school_id FROM public.users u WHERE e.user_id=u.id AND e.school_id IS NULL;
  UPDATE public.notifications n SET school_id=u.school_id FROM public.users u WHERE n.user_id=u.id AND n.school_id IS NULL;
  UPDATE public.sessions s SET school_id=u.school_id FROM public.users u WHERE s.user_id=u.id AND s.school_id IS NULL;
  UPDATE public.audit_logs a SET school_id=u.school_id FROM public.users u WHERE a.user_id=u.id AND a.school_id IS NULL;
  UPDATE public.locations SET school_id=legacy_id WHERE school_id IS NULL;
  UPDATE public.settings SET school_id=legacy_id WHERE school_id IS NULL;

  IF to_regclass('public.leave_records') IS NOT NULL THEN
    UPDATE public.leave_records x SET school_id=u.school_id FROM public.users u WHERE x.user_id=u.id AND x.school_id IS NULL;
  END IF;
  IF to_regclass('public.teacher_locations') IS NOT NULL THEN
    UPDATE public.teacher_locations x SET school_id=u.school_id FROM public.users u WHERE x.user_id=u.id AND x.school_id IS NULL;
  END IF;
  IF to_regclass('public.work_schedules') IS NOT NULL THEN
    UPDATE public.work_schedules x SET school_id=u.school_id FROM public.users u WHERE x.user_id=u.id AND x.school_id IS NULL;
  END IF;
  FOREACH t IN ARRAY ARRAY['announcements','backup_logs','notification_settings',
    'notification_weekly_schedule','school_calendar','push_subscriptions','reminder_deliveries'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('UPDATE public.%I SET school_id=$1 WHERE school_id IS NULL', t) USING legacy_id;
    END IF;
  END LOOP;

  -- Replace global unique keys with school-scoped keys, retaining all rows.
  IF to_regclass('public.school_calendar') IS NOT NULL THEN
    ALTER TABLE public.school_calendar DROP CONSTRAINT IF EXISTS school_calendar_calendar_date_key;
    CREATE UNIQUE INDEX IF NOT EXISTS school_calendar_school_date_unique ON public.school_calendar(school_id, calendar_date);
  END IF;
  IF to_regclass('public.notification_settings') IS NOT NULL THEN
    ALTER TABLE public.notification_settings DROP CONSTRAINT IF EXISTS notification_settings_role_notification_type_key;
    -- This table intentionally supports multiple reminders for the same role/type
    -- (see migrate-multiple-reminders.sql). Do not add a unique index here: doing
    -- so would fail on valid existing rows and block the whole backfill transaction.
    CREATE INDEX IF NOT EXISTS notification_settings_school_role_type_idx
      ON public.notification_settings(school_id, role, notification_type);
  END IF;
  IF to_regclass('public.notification_weekly_schedule') IS NOT NULL THEN
    ALTER TABLE public.notification_weekly_schedule DROP CONSTRAINT IF EXISTS notification_weekly_schedule_day_of_week_key;
    CREATE UNIQUE INDEX IF NOT EXISTS notification_weekly_schedule_school_day_unique ON public.notification_weekly_schedule(school_id, day_of_week);
  END IF;
END $$;
COMMIT;
