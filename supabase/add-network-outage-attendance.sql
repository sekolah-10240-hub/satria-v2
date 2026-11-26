CREATE TABLE IF NOT EXISTS public.attendance_network_outages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  outage_date DATE NOT NULL,
  handling_mode TEXT NOT NULL CHECK (handling_mode IN ('auto_approve', 'bulk_approve')),
  declared_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, outage_date)
);

ALTER TABLE public.attendance_network_outages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.attendance_network_outages FROM anon, authenticated;
GRANT ALL ON public.attendance_network_outages TO service_role;
