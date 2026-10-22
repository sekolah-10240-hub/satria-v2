-- Add a reversible archive state for schools without changing their data.
BEGIN;

ALTER TABLE public.schools
  DROP CONSTRAINT IF EXISTS schools_status_check;

ALTER TABLE public.schools
  ADD CONSTRAINT schools_status_check
  CHECK (status IN ('pending', 'active', 'suspended', 'rejected', 'archived'));

COMMIT;
