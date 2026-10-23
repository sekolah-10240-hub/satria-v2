-- Masa keluar khas untuk hari Jumaat. NULL bermaksud guna masa keluar biasa.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS guru_masa_keluar_jumaat TIME;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS akp_masa_keluar_jumaat TIME;
