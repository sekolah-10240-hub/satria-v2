-- SATRIA: Cuti guru sahaja dan cuti peristiwa PPD per sekolah.
-- Rekod individu yang lama kekal sama; rekod kumpulan menghasilkan satu rekod
-- leave_records bagi setiap pengguna sasaran supaya kawalan punch sedia ada berfungsi.

ALTER TABLE public.leave_records
  ADD COLUMN IF NOT EXISTS leave_group_id UUID,
  ADD COLUMN IF NOT EXISTS leave_scope TEXT[];

ALTER TABLE public.leave_records
  DROP CONSTRAINT IF EXISTS leave_records_jenis_check;

ALTER TABLE public.leave_records
  ADD CONSTRAINT leave_records_jenis_check CHECK (jenis IN (
    'cuti_rehat_khas', 'cuti_sakit', 'cuti_tanpa_rekod',
    'kursus', 'mesyuarat', 'tugas_rasmi', 'aktiviti_luar',
    'lain_lain_urusan', 'cuti_guru_sahaja', 'cuti_peristiwa_ppd'
  ));

CREATE INDEX IF NOT EXISTS idx_leave_records_group
  ON public.leave_records(leave_group_id)
  WHERE leave_group_id IS NOT NULL;
