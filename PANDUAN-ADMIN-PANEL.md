# Panduan Setup Admin Panel SATRIA

Ikut langkah ini mengikut turutan.

---

## LANGKAH A: Jalankan SQL di Supabase (5 minit)

1. Buka [supabase.com](https://supabase.com) → projek anda
2. Klik **SQL Editor** → **New query**
3. Salin SEMUA kandungan fail:
   ```
   supabase/schema-admin-extended.sql
   ```
4. Klik **Run**
5. Pastikan mesej **Success** muncul

Ini menambah:
- Kategori pengguna (Guru, AKP, Pentadbir)
- Jadual waktu bekerja AKP
- Jadual cuti & tugas rasmi
- Jadual pengumuman & backup

---

## LANGKAH B: Jalankan Admin Panel di Komputer (sudah siap!)

Saya sudah:
- Pasang **Node.js v24**
- Pasang **469 packages** (npm install)
- Cipta fail **`.env.local`** dengan kredensial Supabase anda
- **Build berjaya** — 19 halaman admin siap

### Cara buka admin panel:

**Cara 1 — Double-click:**
```
admin-panel/start-dev.bat
```

**Cara 2 — Terminal:**
```bash
cd admin-panel
npm run dev
```

Buka pelayar: **http://localhost:3000**

---

## LANGKAH C: Deploy Admin Panel ke Vercel (Staging)

### 1. Cipta projek Vercel baru

1. Buka [vercel.com](https://vercel.com) → **Add New Project**
2. Import repo **satria-v2** (sama repo)
3. **PENTING** — tetapan ini:

| Tetapan | Nilai |
|---------|--------|
| **Root Directory** | `admin-panel` ← klik Edit, pilih folder ini |
| **Framework Preset** | Next.js (auto detect) |
| **Build Command** | `npm run build` |
| **Output Directory** | `.next` |

4. **Environment Variables** — tambah:

| Name | Value |
|------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL Supabase staging sahaja |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon/publishable key Supabase staging sahaja |
| `NEXT_PUBLIC_SATRIA_API_URL` | URL projek aplikasi utama `satria-v3` |

Jangan masukkan `SUPABASE_SERVICE_ROLE_KEY` dalam projek Admin Panel. Key itu hanya untuk environment server projek API utama. Pastikan perubahan lokal sudah berada pada branch GitHub yang dipilih Vercel sebelum deploy; import `main` yang belum dikemas kini akan menggunakan kod lama. Selepas menukar environment variable, redeploy projek panel.

2. Cipta projek aplikasi utama `satria-v3` secara berasingan dengan Root Directory `.`. Tetapkan `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SATRIA_SUPABASE_URL` dan `SATRIA_SUPABASE_ANON_KEY` daripada Supabase staging. Selepas URL projek utama dan panel diketahui, tetapkan `NEXT_PUBLIC_SATRIA_API_URL` dan `SATRIA_ADMIN_PANEL_URL` supaya kedua-duanya saling menunjuk ke projek v3.

3. Deploy hanya selepas kod staging berada di GitHub dan semua environment variable staging lengkap. Jangan gunakan nilai dari Supabase production.

### 3. URL anda

Selepas deploy:
```
https://satria-admin-xxxxx.vercel.app
```

---

## Ringkasan 2 App SATRIA

| App | URL | Untuk |
|-----|-----|-------|
| **App Guru** | `satria-v2.vercel.app` | Guru punch di telefon |
| **Admin Panel** | `satria-admin.vercel.app` | Pentadbir di desktop |

Kedua-dua guna **database Supabase yang sama**.

---

## Menu Admin Panel (15 modul)

- Dashboard (statistik + 4 carta)
- Pengguna (Guru, AKP, Pentadbir)
- Kehadiran
- Waktu Bekerja AKP
- GPS & Geofencing (peta interaktif)
- Cuti & Tugas Rasmi
- Peranti
- Laporan (CSV, Excel)
- Analisis
- Notifikasi
- Pengumuman
- Import Data Excel
- Backup & Restore
- Log Aktiviti
- Tetapan Sistem

---

## Masalah Biasa

| Masalah | Penyelesaian |
|---------|-------------|
| npm install gagal | Rangkaian sekolah — guna WiFi lain atau hotspot telefon |
| Data kosong di dashboard | Jalankan `schema-admin-extended.sql` dulu |
| Build gagal di Vercel | Pastikan Root Directory = `admin-panel` |
| Peta tidak muncul | Normal di server — refresh halaman |
