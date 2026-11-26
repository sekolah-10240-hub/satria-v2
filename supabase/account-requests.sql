-- Run only after reviewing and installing the accompanying app/API changes.
-- No existing user or attendance rows are changed by this migration.
BEGIN;
CREATE TABLE IF NOT EXISTS public.account_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nama varchar(255) NOT NULL CHECK (length(trim(nama)) > 0),
  no_kp varchar(12) NOT NULL CHECK (no_kp ~ '^[0-9]{12}$'),
  jawatan varchar(255), telefon varchar(20), emel varchar(255),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  source_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.users(id),
  review_note varchar(1000),
  created_user_id uuid REFERENCES public.users(id),
  CHECK ((status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (status <> 'pending' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS account_requests_pending_ic ON public.account_requests(no_kp) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS account_requests_source_time ON public.account_requests(source_hash, created_at);
CREATE INDEX IF NOT EXISTS account_requests_status_time ON public.account_requests(status, created_at);
ALTER TABLE public.account_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.account_requests TO service_role;

CREATE OR REPLACE FUNCTION public.submit_account_request(p_data jsonb, p_source text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_source IS NULL OR length(p_source) <> 64 THEN RAISE EXCEPTION 'Invalid source'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_source, 0));
  IF (SELECT count(*) FROM public.account_requests WHERE source_hash = p_source AND created_at > now() - interval '1 hour') >= 10 THEN
    RETURN jsonb_build_object('limited', true);
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE no_kp = p_data->>'no_kp') THEN RETURN '{}'::jsonb; END IF;
  INSERT INTO public.account_requests (nama,no_kp,jawatan,telefon,emel,source_hash)
  VALUES (p_data->>'nama',p_data->>'no_kp',p_data->>'jawatan',p_data->>'telefon',p_data->>'emel',p_source)
  ON CONFLICT (no_kp) WHERE status = 'pending' DO NOTHING;
  RETURN '{}'::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_account_request(p_id uuid, p_admin uuid, p_decision text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE request public.account_requests%ROWTYPE; new_user uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = p_admin
      AND role IN ('admin', 'system_admin', 'super_admin')
      AND status = 'aktif'
  ) THEN
    RAISE EXCEPTION 'Admin required';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approved','rejected') OR length(coalesce(p_note,'')) > 1000
    OR (p_decision = 'rejected' AND length(trim(coalesce(p_note,''))) = 0) THEN RAISE EXCEPTION 'Invalid decision'; END IF;
  SELECT * INTO request FROM public.account_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','Permohonan tidak ditemui.'); END IF;
  IF request.status <> 'pending' THEN RETURN jsonb_build_object('error','Permohonan ini sudah disemak. Muat semula senarai.'); END IF;
  IF p_decision = 'approved' THEN
    INSERT INTO public.users (nama,no_kp,jawatan,telefon,emel,role,status,kategori)
    VALUES (request.nama,request.no_kp,request.jawatan,request.telefon,request.emel,'guru','aktif','guru')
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

-- Old browser code must not auto-create active accounts. Admin creation/import/
-- user backup restoration now use /api/admin/users with an admin session.
REVOKE INSERT ON public.users FROM anon, authenticated;
COMMIT;
