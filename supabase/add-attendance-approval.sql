ALTER TABLE attendance
  ADD COLUMN IF NOT EXISTS is_offline BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS approval_type TEXT,
  ADD COLUMN IF NOT EXISTS approval_status TEXT,
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

ALTER TABLE attendance
  DROP CONSTRAINT IF EXISTS attendance_approval_type_check,
  DROP CONSTRAINT IF EXISTS attendance_approval_status_check,
  ADD CONSTRAINT attendance_approval_type_check
    CHECK (approval_type IS NULL OR approval_type IN ('offline', 'luar_kawasan', 'offline_luar_kawasan')),
  ADD CONSTRAINT attendance_approval_status_check
    CHECK (approval_status IS NULL OR approval_status IN ('pending', 'approved'));

CREATE INDEX IF NOT EXISTS idx_attendance_pending_approval
  ON attendance (approval_status, tarikh DESC)
  WHERE approval_status = 'pending';
