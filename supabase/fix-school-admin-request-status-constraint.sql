-- Allow automatically approved requests to have no reviewing Super Admin.
-- Manual approvals and all rejections still require a reviewer.
BEGIN;

ALTER TABLE public.school_admin_requests
  DROP CONSTRAINT IF EXISTS school_admin_request_status_check;

ALTER TABLE public.school_admin_requests
  ADD CONSTRAINT school_admin_request_status_check CHECK (
    (status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (
      status IN ('approved', 'rejected')
      AND reviewed_at IS NOT NULL
      AND (
        reviewed_by IS NOT NULL
        OR (status = 'approved' AND created_user_id IS NOT NULL)
      )
    )
  );

NOTIFY pgrst, 'reload schema';
COMMIT;
