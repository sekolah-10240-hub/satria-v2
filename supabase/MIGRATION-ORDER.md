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

### 6. Attendance Daily Unique (OPTIONAL - Jalankan jika perlu)
```
schema-attendance-daily-unique.sql
```
- Menambah unique constraint untuk attendance records

### 7. Guru Work Hours (OPTIONAL - Jalankan jika perlu)
```
schema-guru-work-hours.sql
```
- Menambah table untuk tracking work hours

### 8. Leave Pemakluman (OPTIONAL - Jalankan jika perlu)
```
schema-leave-pemakluman.sql
```
- Menambah table untuk leave pemakluman

### 9. Punch Types Cleanup (OPTIONAL - Jalankan jika perlu)
```
schema-punch-types-cleanup.sql
```
- Cleanup punch types yang tidak digunakan

### 10. Policies Anon (OPTIONAL - Jalankan jika perlu)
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
- RLS fix scripts jika ada masalah

## Notes

- Jalankan setiap file secara berasingan di Supabase SQL Editor
- Tunggu setiap migration selesai sebelum jalankan yang seterusnya
- Check untuk error messages selepas setiap migration
- Backup database sebelum jalankan migration (jika perlu)
