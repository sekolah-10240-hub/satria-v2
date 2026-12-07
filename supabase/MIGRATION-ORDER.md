# SATRIA Database Migration Order

## Urutan Jalankan SQL Migration

Jalankan SQL files ini dalam urutan yang betul di Supabase SQL Editor:

### 1. Base Schema (WAJIB - Jalankan dahulu)
```
schema.sql
```
- Membuat semua tables asas
- Menetapkan RLS policies asas
- Menambah seed data (admin user, sample teacher, school location)

### 2. Admin Extended Schema (WAJIB - Jalankan selepas schema.sql)
```
schema-admin-extended.sql
```
- Menambah column: kategori, bahagian, telefon, emel ke users table
- Membuat table: work_schedules, leave_records, announcements, backup_logs
- Menambah column radius settings untuk setiap jenis lokasi
- Menambah column masa bekerja untuk guru dan AKP
- Menambah column biometric_required ke settings
- Menambah RLS policies untuk tables baru
- Menambah sample AKP user

### 3. Biometric Exemption (WAJIB - Jalankan selepas schema-admin-extended.sql)
```
schema-biometric-exemption.sql
```
- Menambah column biometric_exemption ke users table
- Membenarkan admin untuk off biometrik untuk user tertentu

### 4. Users Archive (WAJIB - Jalankan selepas schema-biometric-exemption.sql)
```
schema-users-archive.sql
```
- Menambah status 'arkib' ke users table
- Menambah column: arkib_pada, sebab_arkib, arkib_oleh
- Menambah index untuk arkib_pada

### 5. Teacher Locations (WAJIB - Jalankan selepas schema-users-archive.sql)
```
schema-teacher-locations.sql
```
- Membuat table teacher_locations untuk real-time location tracking
- Menambah RLS policies untuk teacher_locations

### 6. Flexible Work Hours (WAJIB - Jalankan sebelum mengaktifkan ciri waktu fleksibel)
```
schema-flexible-work-hours.sql
```
- Menambah tetapan waktu kerja fleksibel dan tempoh harian 8 atau 9 jam kepada pengguna

### 7. Attendance Daily Unique (OPTIONAL - Jalankan jika perlu)
```
schema-attendance-daily-unique.sql
```
- Menambah unique constraint untuk attendance records

### 8. Guru Work Hours (OPTIONAL - Jalankan jika perlu)
```
schema-guru-work-hours.sql
```
- Menambah table untuk tracking work hours

### 9. Leave Pemakluman (OPTIONAL - Jalankan jika perlu)
```
schema-leave-pemakluman.sql
```
- Menambah table untuk leave pemakluman

### 10. Punch Types Cleanup (OPTIONAL - Jalankan jika perlu)
```
schema-punch-types-cleanup.sql
```
- Cleanup punch types yang tidak digunakan

### 11. Policies Anon (OPTIONAL - Jalankan jika perlu)
```
policies-anon.sql
```
- Menambah policies untuk anonymous access

## Fix RLS Policies (Jika ada masalah RLS)

Jika ada masalah dengan RLS policies untuk teacher_locations, jalankan dalam urutan ini:

1. `disable-rls-teacher-locations.sql` - Disable RLS sementara
2. `enable-rls-teacher-locations.sql` - Enable RLS semula
3. `fix-teacher-locations-rls.sql` - Fix RLS policies
4. `fix-teacher-locations-rls-v2.sql` - Fix RLS policies version 2

## Auto-Delete Functions (OPTIONAL)

Jalankan ini untuk auto-delete lama records:

1. `auto-delete-audit-logs.sql` - Auto-delete audit logs lama
2. `auto-delete-sessions.sql` - Auto-delete sessions lama
3. `auto-delete-teacher-locations.sql` - Auto-delete teacher locations lama

## Add Start Times to Settings (OPTIONAL)

Jalankan ini jika perlu tambah start times ke settings:

1. `add-start-times-to-settings.sql` - Tambah start times column

## Fix Leave Records RLS (OPTIONAL)

Jalankan ini jika ada masalah RLS untuk leave records:

1. `fix-leave-records-rls.sql` - Fix RLS policies untuk leave records

## Summary

**WAJIB (Minimum untuk sistem berfungsi):**
1. schema.sql
2. schema-admin-extended.sql
3. schema-biometric-exemption.sql
4. schema-users-archive.sql
5. schema-teacher-locations.sql

**OPTIONAL (Untuk features tambahan):**
- Schema extensions untuk features khusus
- Auto-delete functions untuk maintenance

### Multi-school rollout (staging dahulu)

Selepas semua migration asas dan migration tambahan yang digunakan oleh pemasangan selesai, jalankan fail berikut satu demi satu dalam Supabase Dashboard → SQL Editor:

1. Buat dan sahkan sandaran production yang boleh dipulihkan.
2. Jalankan `migrate-multi-school.sql`. Ini menyediakan jadual sekolah, medan `school_id` dan RPC; fail ini tidak mengubah baris data sedia ada.
3. Jalankan `migrate-multi-school-backfill.sql`. Ia mencipta pautan sekolah asal daripada nama sekolah dalam `settings` dan mengisi `school_id` pada rekod lama. UUID dijana oleh database; tidak perlu ditaip sendiri.
4. Pada projek yang fasa 1-nya dijalankan sebelum kemas kini ini, jalankan `fix-school-admin-settings.sql`. Ia hanya menambah tetapan lalai bagi sekolah aktif yang belum mempunyai baris tetapan; ia tidak menimpa RPC kelulusan terkini.
5. Jalankan `bootstrap-super-admin.sql` untuk menetapkan akaun Super Admin yang sudah dipilih. Jalankan selepas kedua-dua fasa berjaya.
6. Selepas `account-requests.sql` dan migration multi-sekolah berjaya, jalankan `migrate-admin-school-role.sql` untuk menambah peranan `admin_school` serta pautan sekolah pada permohonan akaun guru.
7. Jalankan `add-school-admin-access.sql` untuk menyediakan flag akses Admin Sekolah yang digunakan API. Nilai lalai `false` mengekalkan akses terhad; skrip selamat dijalankan semula.
8. Jalankan `grant-service-role-api-access.sql` supaya API server boleh mengakses jadual dan sequence `public`. Hak ini hanya diberi kepada `service_role`, bukan `anon` atau `authenticated`.
9. Jalankan `admin-password-auth.sql`. Hash kata laluan berada dalam jadual berasingan yang tidak boleh dibaca oleh anon/authenticated; data dan kebenaran baca jadual `users` tidak diubah.
10. Pemohon Admin Sistem yang masih pending sebelum migrasi ini boleh menghantar semula borang sekolah yang sama untuk menetapkan kata laluan. Jalankan `set-existing-admin-password.sql` berasingan untuk setiap akaun Admin Sistem/Super Admin sedia ada, kemudian deploy kod panel/API sepadan.
11. Pendaftaran sekolah baharu meminta kata laluan; hash hanya disalin ke akaun apabila Super Admin meluluskan permohonan.
12. Uji di staging dan semak setiap jadual tambahan sebelum production. Permohonan akaun lama yang tiada `school_id` kekal selamat dan perlu disemak Super Admin sebelum ditugaskan kepada sekolah.

Jika fasa 1 berjaya tetapi fasa 2 gagal, jangan jalankan bootstrap atau buka sekolah baharu. Baca ralat fasa 2 dan baiki dahulu. Kedua-dua migration boleh dijalankan semula; fasa backfill hanya mengisi `school_id` yang masih NULL. Untuk `notification_settings`, fasa backfill sengaja membuat indeks biasa, bukan unik, kerana sistem menyokong beberapa reminder dengan role dan notification type yang sama. Jangan padam rekod berganda untuk mengatasi ralat indeks.

Migration ini menyediakan asas sekolah, backfill `school_id`, dan RPC permohonan/kelulusan. Panel admin menggunakan custom session, jadi query panel kini diproksikan melalui backend yang mengesahkan sesi dan menguatkuasakan `school_id`. Polisi anon lama dalam `policies-anon.sql` masih memberi akses terus kepada beberapa jadual melalui anon key; itu perlu ditangani secara berasingan sebelum mendakwa keseluruhan pangkalan data sudah terasing sepenuhnya.

Bootstrap menggunakan akaun sedia ada yang No. KP-nya telah dipilih dalam `bootstrap-super-admin.sql`. Pastikan sandaran dan migration fasa 1 berjaya sebelum menjalankan. Jangan kongsi No. KP atau token sesi dalam log.
- RLS fix scripts jika ada masalah

## Notes

- Jalankan setiap file secara berasingan di Supabase SQL Editor
- Tunggu setiap migration selesai sebelum jalankan yang seterusnya
- Check untuk error messages selepas setiap migration
- Backup database sebelum jalankan migration (jika perlu)
