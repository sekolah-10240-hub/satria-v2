-- Takwim cuti tahunan: cuti Kementerian (school_id NULL) dan cuti sekolah (school_id sekolah),
-- serta status punch keluar awal.

ALTER TABLE public.school_calendar ADD COLUMN IF NOT EXISTS holiday_type TEXT;

-- Satu rekod bagi setiap tarikh untuk cuti peringkat Kementerian (school_id NULL).
CREATE UNIQUE INDEX IF NOT EXISTS school_calendar_national_date_unique
  ON public.school_calendar(calendar_date) WHERE school_id IS NULL;

-- Aplikasi guru membaca takwim melalui fungsi ini sahaja (jadual kekal tertutup untuk anon).
CREATE OR REPLACE FUNCTION public.get_calendar_for_school(p_school_id uuid, p_from date, p_to date)
RETURNS TABLE (
  calendar_date date,
  day_type text,
  is_working_day boolean,
  holiday_type text,
  description text,
  school_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.calendar_date, c.day_type::text, c.is_working_day, c.holiday_type, c.description, c.school_id
  FROM public.school_calendar c
  WHERE c.calendar_date BETWEEN p_from AND p_to
    AND (c.school_id IS NULL OR c.school_id = p_school_id)
  ORDER BY c.calendar_date;
$$;

REVOKE ALL ON FUNCTION public.get_calendar_for_school(uuid, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_calendar_for_school(uuid, date, date) TO anon, authenticated, service_role;

-- Status 'awal' = punch keluar sebelum masa keluar yang ditetapkan.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.attendance'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%menunggu_pengesahan%'
  LOOP
    EXECUTE format('ALTER TABLE public.attendance DROP CONSTRAINT %I', c.conname);
  END LOOP;
  ALTER TABLE public.attendance ADD CONSTRAINT attendance_status_check
    CHECK (status IN ('hadir', 'lewat', 'luar_radius', 'menunggu_pengesahan', 'ditolak', 'awal'));
END $$;
