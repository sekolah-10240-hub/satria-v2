-- Add private Google Drive references and link approved emergency requests to attendance.
BEGIN;

ALTER TABLE public.emergency_requests
  ADD COLUMN IF NOT EXISTS selfie_drive_file_id text;

ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS emergency_request_id uuid
    REFERENCES public.emergency_requests(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_emergency_request_id
  ON public.attendance (emergency_request_id)
  WHERE emergency_request_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.resolve_emergency_request(
  p_request_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_note text,
  p_school_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  emergency public.emergency_requests%ROWTYPE;
  admin_role text;
  attendance_date date;
  attendance_time time;
  existing_attendance_id uuid;
  new_attendance_id uuid;
BEGIN
  IF p_decision IS NULL OR p_decision NOT IN ('diluluskan', 'ditolak') THEN
    RAISE EXCEPTION 'Keputusan permohonan tidak sah.' USING ERRCODE = 'P0001';
  END IF;

  SELECT role INTO admin_role
  FROM public.users
  WHERE id = p_admin_id AND status = 'aktif'
    AND role IN ('admin', 'system_admin', 'school_admin', 'super_admin');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE = 'P0001';
  END IF;
  IF admin_role <> 'super_admin' AND (
    p_school_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.users WHERE id = p_admin_id AND school_id = p_school_id
    )
  ) THEN
    RAISE EXCEPTION 'Pentadbir tidak mempunyai akses ke sekolah ini.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO emergency
  FROM public.emergency_requests
  WHERE id = p_request_id
  FOR UPDATE;
  IF NOT FOUND OR (p_school_id IS NOT NULL AND emergency.school_id IS DISTINCT FROM p_school_id) THEN
    RAISE EXCEPTION 'Permohonan tidak ditemui di sekolah ini.' USING ERRCODE = 'P0001';
  END IF;
  IF emergency.status <> 'menunggu_pengesahan' THEN
    RAISE EXCEPTION 'Permohonan telah diproses oleh pentadbir lain.' USING ERRCODE = 'P0001';
  END IF;

  IF p_decision = 'diluluskan' THEN
    IF emergency.punch_type IS NULL OR emergency.punch_type NOT IN ('masuk_sekolah', 'keluar_sekolah') THEN
      RAISE EXCEPTION 'Jenis punch permohonan tidak sah.' USING ERRCODE = 'P0001';
    END IF;

    attendance_date := (emergency.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date;
    attendance_time := (emergency.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::time;
    PERFORM pg_advisory_xact_lock(hashtextextended(
      emergency.user_id::text || ':' || attendance_date::text || ':' || emergency.punch_type,
      0
    ));

    SELECT id INTO existing_attendance_id
    FROM public.attendance
    WHERE user_id = emergency.user_id
      AND tarikh = attendance_date
      AND punch_type = emergency.punch_type
    LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'Punch jenis ini sudah direkodkan untuk guru pada tarikh tersebut.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.attendance (
      user_id, school_id, tarikh, masa, latitude, longitude, accuracy,
      lokasi, punch_type, status, emergency_request_id
    )
    VALUES (
      emergency.user_id, emergency.school_id, attendance_date, attendance_time,
      emergency.latitude, emergency.longitude, emergency.accuracy,
      'Permohonan kecemasan', emergency.punch_type, 'hadir', emergency.id
    )
    RETURNING id INTO new_attendance_id;
  END IF;

  UPDATE public.emergency_requests
  SET status = p_decision,
      ulasan_admin = CASE WHEN p_decision = 'ditolak' THEN NULLIF(BTRIM(p_note), '') ELSE NULL END,
      reviewed_by = p_admin_id,
      reviewed_at = NOW()
  WHERE id = emergency.id;

  RETURN jsonb_build_object(
    'request_id', emergency.id,
    'status', p_decision,
    'attendance_id', new_attendance_id,
    'punch_type', emergency.punch_type
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_emergency_request(uuid, uuid, text, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_emergency_request(uuid, uuid, text, text, uuid)
  TO service_role;

COMMIT;
