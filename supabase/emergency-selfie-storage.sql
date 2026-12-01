-- Store emergency selfies in a private Supabase Storage bucket.
BEGIN;

ALTER TABLE public.emergency_requests
  ADD COLUMN IF NOT EXISTS selfie_storage_path text;

CREATE INDEX IF NOT EXISTS idx_emergency_requests_selfie_expiry
  ON public.emergency_requests (created_at)
  WHERE selfie_storage_path IS NOT NULL;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'emergency-selfies',
  'emergency-selfies',
  false,
  3145728,
  ARRAY['image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

COMMIT;
