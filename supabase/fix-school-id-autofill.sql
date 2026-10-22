-- Rekod baharu (punch, peranti, notifikasi, dll.) disimpan tanpa school_id,
-- lalu disembunyikan oleh panel admin yang ditapis mengikut sekolah.
-- Trigger ini mengisi school_id daripada pengguna dan membaiki rekod sedia ada.

CREATE OR REPLACE FUNCTION public.fill_school_id_from_user()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.school_id IS NULL AND NEW.user_id IS NOT NULL THEN
    SELECT school_id INTO NEW.school_id FROM public.users WHERE id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'attendance', 'emergency_requests', 'leave_records', 'teacher_locations',
    'devices', 'notifications', 'reminder_deliveries', 'sessions',
    'push_subscriptions', 'biometric_credentials', 'audit_logs'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS fill_school_id ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER fill_school_id BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fill_school_id_from_user()',
      t
    );
    EXECUTE format(
      'UPDATE public.%I r SET school_id = u.school_id FROM public.users u WHERE r.user_id = u.id AND r.school_id IS NULL AND u.school_id IS NOT NULL',
      t
    );
  END LOOP;
END $$;
