-- Backfill default settings for schools approved before the multi-school fix.
-- This file intentionally does not redefine review_system_admin_request;
-- admin-password-auth.sql owns the current approval RPC implementation.
-- Safe to re-run: it inserts only when a school has no settings row yet.
INSERT INTO public.settings(school_id,school_name)
SELECT s.id,s.name
FROM public.schools s
WHERE s.status='active'
  AND NOT EXISTS (SELECT 1 FROM public.settings x WHERE x.school_id=s.id);
