-- Admin password authentication and approved school-admin password setup.
-- Apply after the multi-school migrations and before deploying the matching app/API.
-- Credentials live in private tables; existing users and attendance are untouched.
-- Existing admins need set-existing-admin-password.sql before they can log in.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.admin_credentials (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.school_admin_request_credentials (
  request_id uuid PRIMARY KEY REFERENCES public.school_admin_requests(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_admin_request_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_credentials, public.school_admin_request_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.admin_credentials, public.school_admin_request_credentials TO service_role;

CREATE TABLE IF NOT EXISTS public.admin_login_attempts (
  source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_login_attempts_source_time_idx
  ON public.admin_login_attempts(source_hash, attempted_at DESC);
ALTER TABLE public.admin_login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_login_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.admin_login_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.admin_password_login(p_no_kp text, p_password text, p_source_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE v_user public.users%ROWTYPE; v_attempts integer;
BEGIN
  IF p_no_kp !~ '^[0-9]{12}$' OR length(coalesce(p_password,'')) < 12
    OR length(p_password) > 1024 OR p_source_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN '{}'::jsonb;
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_source_hash, 0));
  DELETE FROM public.admin_login_attempts
   WHERE source_hash=p_source_hash AND attempted_at < pg_catalog.now() - interval '24 hours';
  SELECT count(*) INTO v_attempts FROM public.admin_login_attempts
   WHERE source_hash=p_source_hash AND attempted_at > pg_catalog.now() - interval '15 minutes';
  IF v_attempts >= 10 THEN RETURN jsonb_build_object('limited', true); END IF;
  INSERT INTO public.admin_login_attempts(source_hash) VALUES(p_source_hash);

  SELECT u.* INTO v_user FROM public.users u
   JOIN public.admin_credentials c ON c.user_id=u.id
   WHERE u.no_kp=p_no_kp AND u.status='aktif'
     AND u.role IN ('admin','admin_school','school_admin','super_admin')
     AND crypt(p_password, c.password_hash)=c.password_hash
   LIMIT 1;
  IF NOT FOUND THEN RETURN '{}'::jsonb; END IF;

  DELETE FROM public.admin_login_attempts WHERE source_hash=p_source_hash;
  RETURN jsonb_build_object('user', jsonb_build_object(
    'id',v_user.id,'nama',v_user.nama,'no_kp',v_user.no_kp,'jawatan',v_user.jawatan,
    'role',v_user.role,'status',v_user.status,'school_id',v_user.school_id));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_password_login(text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_password_login(text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.submit_school_admin_request(p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp, extensions AS $$
DECLARE v_school_id uuid; v_request_id uuid; v_name text; v_normalized text; v_password text;
BEGIN
  v_name := trim(coalesce(p_data->>'school_name',''));
  v_normalized := lower(regexp_replace(v_name, '\s+', ' ', 'g'));
  v_password := coalesce(p_data->>'password','');
  IF v_name = '' OR length(v_name) > 255 OR (p_data->>'no_kp') !~ '^[0-9]{12}$'
    OR trim(coalesce(p_data->>'nama','')) = '' OR length(v_password) < 12 OR length(v_password) > 1024 THEN
    RAISE EXCEPTION 'Maklumat permohonan atau kata laluan tidak sah';
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE no_kp=p_data->>'no_kp') THEN
    RETURN jsonb_build_object('duplicate', true);
  END IF;
  -- Allow an older pending application to set its first password by resubmitting
  -- the same school and No. KP after this migration.
  SELECT r.id,r.school_id INTO v_request_id,v_school_id
    FROM public.school_admin_requests r JOIN public.schools s ON s.id=r.school_id
   WHERE r.no_kp=p_data->>'no_kp' AND r.status='pending' AND s.status='pending'
     AND (s.normalized_name=v_normalized
       OR (nullif(trim(p_data->>'registration_no'),'') IS NOT NULL
           AND s.registration_no=trim(p_data->>'registration_no')))
   ORDER BY r.created_at LIMIT 1 FOR UPDATE OF r;
  IF v_request_id IS NOT NULL THEN
    INSERT INTO public.school_admin_request_credentials(request_id,password_hash)
      VALUES(v_request_id,crypt(v_password,gen_salt('bf',12)))
      ON CONFLICT(request_id) DO UPDATE SET password_hash=excluded.password_hash,created_at=now();
    RETURN jsonb_build_object('school_id',v_school_id,'updated_existing_request',true);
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
  INSERT INTO public.school_admin_request_credentials(request_id,password_hash)
    SELECT r.id,crypt(v_password,gen_salt('bf',12)) FROM public.school_admin_requests r
     WHERE r.school_id=v_school_id;
  RETURN jsonb_build_object('school_id',v_school_id);
END $$;

-- Remove the older overload so it cannot remain as an alternate RPC path.
DROP FUNCTION IF EXISTS public.review_school_admin_request(uuid,uuid,text,text);
CREATE OR REPLACE FUNCTION public.review_school_admin_request(p_id uuid, p_admin uuid, p_decision text, p_note text, p_session_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE request public.school_admin_requests%ROWTYPE; v_user uuid;
BEGIN
  IF p_session_token IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.sessions s JOIN public.users u ON u.id=s.user_id
     WHERE s.token=p_session_token AND s.user_id=p_admin
       AND s.expires_at>now() AND u.role='super_admin' AND u.status='aktif'
  ) THEN RAISE EXCEPTION 'Sesi Super Admin sah diperlukan'; END IF;
  IF p_decision NOT IN ('approved','rejected') OR length(coalesce(p_note,'')) > 1000
    OR (p_decision='rejected' AND length(trim(coalesce(p_note,'')))=0) THEN RAISE EXCEPTION 'Keputusan tidak sah'; END IF;
  SELECT * INTO request FROM public.school_admin_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','Permohonan tidak ditemui.'); END IF;
  IF request.status <> 'pending' THEN RETURN jsonb_build_object('error','Permohonan telah disemak.'); END IF;
  IF p_decision='approved' THEN
    IF NOT EXISTS (SELECT 1 FROM public.school_admin_request_credentials WHERE request_id=request.id) THEN
      RETURN jsonb_build_object('error','Permohonan lama tiada kata laluan. Minta pemohon daftar semula.');
    END IF;
    INSERT INTO public.users(nama,no_kp,jawatan,telefon,emel,role,status,kategori,school_id)
      VALUES(request.nama,request.no_kp,request.jawatan,request.telefon,request.emel,'school_admin','aktif','guru',request.school_id)
      ON CONFLICT(no_kp) DO NOTHING RETURNING id INTO v_user;
    IF v_user IS NULL THEN RETURN jsonb_build_object('error','No. KP telah berdaftar.'); END IF;
    INSERT INTO public.admin_credentials(user_id,password_hash)
      SELECT v_user,c.password_hash FROM public.school_admin_request_credentials c
       WHERE c.request_id=request.id;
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
  DELETE FROM public.school_admin_request_credentials WHERE request_id=p_id;
  RETURN jsonb_build_object('id',p_id,'status',p_decision,'user_id',v_user);
END $$;

REVOKE ALL ON FUNCTION public.submit_school_admin_request(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_school_admin_request(uuid,uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_school_admin_request(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_school_admin_request(uuid,uuid,text,text,text) TO service_role;

COMMIT;
