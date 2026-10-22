# SATRIA Admin Panel

Modul Pentadbir enterprise untuk Sistem SATRIA.

## Teknologi

- Next.js 15 + TypeScript
- Tailwind CSS + Shadcn UI
- Supabase
- Recharts
- Leaflet.js

## Setup

### 1. Pasang Node.js

Muat turun dari [nodejs.org](https://nodejs.org) (LTS version)

### 2. Pasang dependencies

```bash
cd admin-panel
npm install
```

### 3. Konfigurasi environment

```bash
cp .env.local.example .env.local
```

Edit `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=https://nwteasmqpclaequuzdbl.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

### 4. Jalankan SQL tambahan

Di Supabase SQL Editor, jalankan:
`supabase/schema-admin-extended.sql`

Untuk pilihan kelulusan pendaftaran sekolah, pastikan migration berikut juga telah
dijalankan mengikut turutan:

1. `supabase/admin-password-auth.sql`
2. `supabase/school-registration-approval-mode.sql`
3. `supabase/fix-school-admin-request-status-constraint.sql` (pembaikan jika kelulusan automatik gagal pada kekangan status permohonan)

Super Admin boleh menetapkan sama ada pendaftaran Admin Sistem sekolah memerlukan
semakan manual atau diluluskan secara automatik. Tetapan ini hanya berkuat kuasa
untuk permohonan baharu; permohonan yang sedang menunggu kekal menunggu semakan.

### 5. Jalankan development server

```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000)

## Deploy ke Vercel

1. Push folder `admin-panel` ke GitHub
2. Import di Vercel sebagai projek berasingan
3. Framework: **Next.js**
4. Root Directory: `admin-panel`
5. Tambah Environment Variables dari `.env.local`
6. Deploy

## Menu Modul

| Menu | Fungsi |
|------|--------|
| Dashboard | Statistik & carta masa nyata |
| Pengguna | CRUD Guru, AKP, Pentadbir |
| Kehadiran | Rekod kehadiran harian |
| Waktu Bekerja | Jadual AKP |
| GPS & Geofencing | Lokasi & peta interaktif |
| Cuti & Tugas Rasmi | Cuti, kursus, mesyuarat |
| Peranti | Pendaftaran peranti |
| Laporan | PDF, Excel, CSV |
| Analisis | Dashboard analitik |
| Notifikasi | Pusat notifikasi |
| Pengumuman | Hantar pengumuman |
| Import Data | Import Excel bulk |
| Backup | Backup & restore |
| Log Aktiviti | Audit trail |
| Tetapan | Konfigurasi sistem |

## Warna Tema

Primary: `#184D47`
