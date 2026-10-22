-- Adds the separately appointed Pentadbir Sekolah role.
-- Run manually in Supabase after taking a database backup.
-- Existing user and attendance rows are preserved.
BEGIN;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'admin_school', 'guru', 'school_admin', 'super_admin'));

ALTER TABLE public.account_requests
  ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id);
CREATE INDEX IF NOT EXISTS account_requests_school_status_idx
  ON public.account_requests(school_id, status, created_at);

CREATE OR REPLACE FUNCTION public.submit_account_request(p_data jsonb, p_source text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE v_school_id uuid := nullif(p_data->>'school_id', '')::uuid;
BEGIN
  IF p_source IS NULL OR length(p_source) <> 64 THEN RAISE EXCEPTION 'Invalid source'; END IF;
  IF v_school_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.schools WHERE id=v_school_id AND status='active') THEN
    RAISE EXCEPTION 'Pilih sekolah aktif yang sah.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_source, 0));
  IF (SELECT count(*) FROM public.account_requests WHERE source_hash = p_source AND created_at > now() - interval '1 hour') >= 10 THEN
    RETURN jsonb_build_object('limited', true);
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE no_kp = p_data->>'no_kp') THEN RETURN '{}'::jsonb; END IF;
  INSERT INTO public.account_requests (nama,no_kp,jawatan,telefon,emel,source_hash,school_id)
  VALUES (p_data->>'nama',p_data->>'no_kp',p_data->>'jawatan',p_data->>'telefon',p_data->>'emel',p_source,v_school_id)
  ON CONFLICT (no_kp) WHERE status = 'pending' DO NOTHING;
  RETURN '{}'::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_account_request(p_id uuid, p_admin uuid, p_decision text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE request public.account_requests%ROWTYPE; reviewer public.users%ROWTYPE; new_user uuid;
BEGIN
  SELECT * INTO reviewer FROM public.users WHERE id=p_admin AND status='aktif'
    AND role IN ('admin','admin_school','school_admin','super_admin');
  IF NOT FOUND THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approved','rejected') OR length(coalesce(p_note,'')) > 1000
    OR (p_decision = 'rejected' AND length(trim(coalesce(p_note,''))) = 0) THEN RAISE EXCEPTION 'Invalid decision'; END IF;
  SELECT * INTO request FROM public.account_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','Permohonan tidak ditemui.'); END IF;
  IF reviewer.role <> 'super_admin' AND request.school_id IS DISTINCT FROM reviewer.school_id THEN
    RAISE EXCEPTION 'Permohonan ini bukan daripada sekolah pentadbir.';
  END IF;
  IF request.status <> 'pending' THEN RETURN jsonb_build_object('error','Permohonan ini sudah disemak. Muat semula senarai.'); END IF;
  IF p_decision = 'approved' THEN
    INSERT INTO public.users (nama,no_kp,jawatan,telefon,emel,role,status,kategori,school_id)
    VALUES (request.nama,request.no_kp,request.jawatan,request.telefon,request.emel,'guru','aktif','guru',request.school_id)
    ON CONFLICT (no_kp) DO NOTHING RETURNING id INTO new_user;
    IF new_user IS NULL THEN RETURN jsonb_build_object('error','No. KP sudah mempunyai akaun. Semak pengguna sedia ada; akaun tersebut tidak diubah.'); END IF;
  END IF;
  UPDATE public.account_requests SET status=p_decision, reviewed_at=now(), reviewed_by=p_admin,
    review_note=coalesce(p_note,''), created_user_id=new_user WHERE id=p_id;
  RETURN jsonb_build_object('id',p_id,'status',p_decision,'user_id',new_user);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_account_request(jsonb,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_account_request(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_account_request(jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_account_request(uuid,uuid,text,text) TO service_role;
COMMIT;
