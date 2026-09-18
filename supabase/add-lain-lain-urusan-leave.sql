-- Tambah jenis cuti Lain-lain Urusan pada rekod sedia ada.
ALTER TABLE public.leave_records
  DROP CONSTRAINT IF EXISTS leave_records_jenis_check;

ALTER TABLE public.leave_records
  ADD CONSTRAINT leave_records_jenis_check CHECK (jenis IN (
    'cuti_rehat_khas', 'cuti_sakit', 'cuti_tanpa_rekod',
    'kursus', 'mesyuarat', 'tugas_rasmi', 'aktiviti_luar',
    'lain_lain_urusan'
  ));