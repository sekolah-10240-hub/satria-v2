-- SATRIA multi-school foundation. Apply only after a verified production backup.
-- Phase 1 of 2: create the multi-school schema. Existing rows are not changed.
-- Run migrate-multi-school-backfill.sql after this file succeeds.
BEGIN;

CREATE TABLE IF NOT EXISTS public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  normalized_name text NOT NULL,
  registration_no varchar(100),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','rejected','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schools_normalized_name_unique UNIQUE (normalized_name)
);
CREATE UNIQUE INDEX IF NOT EXISTS schools_registration_no_unique
  ON public.schools (registration_no) WHERE registration_no IS NOT NULL AND registration_no <> '';

-- Register the original SATRIA school from its existing settings row.
-- The UUID is generated once and recovered by normalized school name in phase 2.
INSERT INTO public.schools(name,normalized_name,status)
SELECT src.name, lower(regexp_replace(trim(src.name), '\s+', ' ', 'g')), 'active'
FROM (SELECT coalesce((SELECT school_name FROM public.settings ORDER BY created_at LIMIT 1), 'Sekolah SATRIA') AS name) src
ON CONFLICT (normalized_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.school_admin_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id),
  nama varchar(255) NOT NULL,
  no_kp varchar(12) NOT NULL CHECK (no_kp ~ '^[0-9]{12}$'),
  jawatan varchar(255), telefon varchar(20), emel varchar(255),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.users(id),
  review_note varchar(1000),
  created_user_id uuid REFERENCES public.users(id),
  CONSTRAINT school_admin_request_status_check CHECK (
    (status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (status <> 'pending' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS school_admin_request_pending_ic
  ON public.school_admin_requests(no_kp) WHERE status = 'pending';

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (role IN ('admin','guru','school_admin','super_admin'));
ALTER TABLE public.devices ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.biometric_credentials ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.emergency_requests ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);

-- These tables are installed by optional/extended migrations; add the tenant key
-- only when present so this migration works across documented install variants.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['work_schedules','leave_records','announcements','backup_logs',
    'teacher_locations','notification_settings','notification_weekly_schedule',
    'school_calendar','push_subscriptions','reminder_deliveries'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id)', t);
    END IF;
  END LOOP;
END $$;

ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_admin_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.schools, public.school_admin_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.schools, public.school_admin_requests TO service_role;

CREATE INDEX IF NOT EXISTS idx_users_school_id ON public.users(school_id);
CREATE INDEX IF NOT EXISTS idx_attendance_school_id ON public.attendance(school_id);
CREATE INDEX IF NOT EXISTS idx_locations_school_id ON public.locations(school_id);
CREATE INDEX IF NOT EXISTS idx_settings_school_id ON public.settings(school_id);

CREATE OR REPLACE FUNCTION public.submit_school_admin_request(p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE v_school_id uuid; v_name text; v_normalized text;
BEGIN
  v_name := trim(coalesce(p_data->>'school_name',''));
  v_normalized := lower(regexp_replace(v_name, '\s+', ' ', 'g'));
  IF v_name = '' OR length(v_name) > 255 OR (p_data->>'no_kp') !~ '^[0-9]{12}$'
    OR trim(coalesce(p_data->>'nama','')) = '' THEN RAISE EXCEPTION 'Maklumat permohonan tidak sah'; END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE no_kp=p_data->>'no_kp') THEN
    RETURN jsonb_build_object('duplicate', true);
  END IF;
  IF EXISTS (SELECT 1 FROM public.schools WHERE normalized_name=v_normalized
    OR (nullif(trim(p_data->>'registration_no'),'') IS NOT NULL AND registration_no=trim(p_data->>'registration_no'))) THEN
    RETURN jsonb_build_object('duplicate', true);
  END IF;
  INSERT INTO public.schools(name,normalized_name,registration_no,status)
    VALUES(v_name,v_normalized,nullif(trim(p_data->>'registration_no'),''),'pending') RETURNING id INTO v_school_id;
  INSERT INTO public.school_admin_requests(school_id,nama,no_kp,jawatan,telefon,emel)
    VALUES(v_school_id,trim(p_data->>'nama'),p_data->>'no_kp',nullif(trim(p_data->>'jawatan'),''),
      nullif(trim(p_data->>'telefon'),''),nullif(trim(p_data->>'emel'),''));
  RETURN jsonb_build_object('school_id',v_school_id);
END $$;

CREATE OR REPLACE FUNCTION public.review_school_admin_request(p_id uuid, p_admin uuid, p_decision text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE request public.school_admin_requests%ROWTYPE; v_user uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id=p_admin AND role='super_admin' AND status='aktif')
    THEN RAISE EXCEPTION 'Super Admin required'; END IF;
  IF p_decision NOT IN ('approved','rejected') OR length(coalesce(p_note,'')) > 1000
    OR (p_decision='rejected' AND length(trim(coalesce(p_note,'')))=0) THEN RAISE EXCEPTION 'Keputusan tidak sah'; END IF;
  SELECT * INTO request FROM public.school_admin_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','Permohonan tidak ditemui.'); END IF;
  IF request.status <> 'pending' THEN RETURN jsonb_build_object('error','Permohonan telah disemak.'); END IF;
  IF p_decision='approved' THEN
    INSERT INTO public.users(nama,no_kp,jawatan,telefon,emel,role,status,kategori,school_id)
      VALUES(request.nama,request.no_kp,request.jawatan,request.telefon,request.emel,'school_admin','aktif','guru',request.school_id)
      ON CONFLICT(no_kp) DO NOTHING RETURNING id INTO v_user;
    IF v_user IS NULL THEN RETURN jsonb_build_object('error','No. KP telah berdaftar.'); END IF;
    UPDATE public.schools SET status='active',updated_at=now() WHERE id=request.school_id;
    INSERT INTO public.settings(school_id,school_name)
      SELECT s.id,s.name FROM public.schools s
       WHERE s.id=request.school_id
         AND NOT EXISTS (SELECT 1 FROM public.settings x WHERE x.school_id=s.id);
  ELSE
    UPDATE public.schools SET status='rejected',updated_at=now() WHERE id=request.school_id;
  END IF;
  UPDATE public.school_admin_requests SET status=p_decision,reviewed_at=now(),reviewed_by=p_admin,
    review_note=coalesce(p_note,''),created_user_id=v_user WHERE id=p_id;
  RETURN jsonb_build_object('id',p_id,'status',p_decision,'user_id',v_user);
END $$;
REVOKE ALL ON FUNCTION public.submit_school_admin_request(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_school_admin_request(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_school_admin_request(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_school_admin_request(uuid,uuid,text,text) TO service_role;

COMMIT;

-- Existing records stay attached to the original data until phase 2 backfills
-- school_id. Do not create new schools/users between phase 1 and phase 2.
