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

## LANGKAH C: Deploy Admin Panel ke Vercel

### 1. Push ke GitHub

Di **GitHub Desktop**:
1. Anda akan nampak banyak fail baru dalam folder `admin-panel/`
2. Summary: `Add SATRIA Admin Panel (Next.js)`
3. **Commit to main**
4. **Push origin**

### 2. Cipta projek Vercel baru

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
| `NEXT_PUBLIC_SUPABASE_URL` | `https://nwteasmqpclaequuzdbl.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key anda |

5. Klik **Deploy**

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

## Menu Admin Panel (21 modul)

- Dashboard
- Pengguna
- Permohonan Akaun
- Kehadiran
- Waktu Bekerja
- GPS & Geofencing
- Lokasi Guru
- Cuti & Tugas Rasmi
- Permohonan Kecemasan
- Peranti
- Laporan
- Analisis
- Notifikasi
- Pengurusan Reminder
- Pengumuman
- Import Data
- Backup
- Pengurusan Data
- Log Aktiviti
- Tetapan
- Pengurusan Takwim

---

## Masalah Biasa

| Masalah | Penyelesaian |
|---------|-------------|
| npm install gagal | Rangkaian sekolah — guna WiFi lain atau hotspot telefon |
| Data kosong di dashboard | Jalankan `schema-admin-extended.sql` dulu |
| Build gagal di Vercel | Pastikan Root Directory = `admin-panel` |
| Peta tidak muncul | Normal di server — refresh halaman |
