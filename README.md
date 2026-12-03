# SATRIA v2.0

**Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran**

Sistem kehadiran sekolah moden dengan login No KP + biometrik (WebAuthn), geofencing GPS, selfie verification, dan dashboard admin/guru.

---

## Teknologi

| Komponen | Teknologi |
|----------|-----------|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend / DB | Supabase (PostgreSQL) |
| Hosting | Vercel |
| Peta | OpenStreetMap + Leaflet.js |
| Biometrik | WebAuthn (Face ID, Touch ID, Fingerprint, Windows Hello) |
| PWA | Service Worker + manifest.json |

---

## Struktur Folder

```
SATRIA V.2/
├── index.html              # Halaman log masuk
├── manifest.json           # PWA manifest
├── sw.js                   # Service worker
├── offline.html            # Halaman luar talian
├── vercel.json             # Konfigurasi Vercel
├── assets/icons/           # Ikon PWA (192, 512)
├── css/
│   ├── variables.css       # Design tokens
│   ├── base.css            # Reset & utiliti
│   ├── components.css      # Komponen UI
│   ├── auth.css            # Halaman login
│   └── dashboard.css       # Layout dashboard
├── js/
│   ├── config.js           # Konfigurasi Supabase
│   ├── utils.js            # Fungsi utiliti
│   ├── supabase-client.js  # API database
│   ├── webauthn.js         # Biometrik
│   ├── auth.js             # Autentikasi
│   ├── geofencing.js       # GPS & radius
│   ├── map.js              # Peta Leaflet
│   ├── camera.js           # Selfie
│   ├── punch.js            # Punch kehadiran
│   ├── device.js           # Pendaftaran peranti
│   ├── notifications.js    # Notifikasi
│   ├── reports.js          # Laporan & eksport
│   └── admin.js            # Modul admin
├── pages/
│   ├── teacher/dashboard.html
│   └── admin/              # 8 halaman pentadbir
└── supabase/
    ├── schema.sql          # Skema database
    └── policies-anon.sql   # Polisi RLS
```

---

## Langkah 1: Setup Supabase

### 1.1 Cipta Projek

1. Pergi ke [supabase.com](https://supabase.com) → **New Project**
2. Namakan projek: `satria-attendance`
3. Pilih region terdekat (Singapore)
4. Simpan **database password**

### 1.2 Jalankan SQL Schema

1. Buka **SQL Editor** di dashboard Supabase
2. Salin kandungan `supabase/schema.sql` → **Run**
3. Salin kandungan `supabase/policies-anon.sql` → **Run**

### 1.3 Setup Storage

1. Pergi ke **Storage** → **New Bucket**
2. Cipta bucket: `selfies` (Private)
3. Cipta bucket: `avatars` (Public)
4. Cipta bucket: `logos` (Public)

Untuk bucket `selfies`, tambah policy:
- **INSERT**: Allow anon
- **SELECT**: Allow anon

### 1.4 Dapatkan API Keys

1. **Settings** → **API**
2. Salin **Project URL** dan **anon public key**

### 1.5 Kemaskini Config

Edit `js/config.js`:

```javascript
const SATRIA_CONFIG = {
  supabase: {
    url: 'https://xxxxx.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
  },
  // ...
};
```

---

## Langkah 2: Deploy ke Vercel

### 2.1 Push ke GitHub

```bash
cd "SATRIA V.2"
git init
git add .
git commit -m "Initial SATRIA v2.0"
git remote add origin https://github.com/USERNAME/satria-v2.git
git push -u origin main
```

### 2.2 Import di Vercel

1. Pergi ke [vercel.com](https://vercel.com) → **Add New Project**
2. Import repositori GitHub
3. Framework Preset: **Other**
4. Root Directory: `.` (default)
5. Klik **Deploy**

### 2.3 Environment Vercel untuk projek staging v3

Jangan guna nilai Supabase production. Tetapkan di projek aplikasi utama:

| Name | Penggunaan |
|------|------------|
| `SUPABASE_URL` | URL projek Supabase staging untuk API server |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key staging untuk manifest |
| `SUPABASE_SECRET_KEY` | Secret key staging untuk API server sahaja; jangan guna awalan `NEXT_PUBLIC_` |
| `SUPABASE_ANON_KEY` | Legacy fallback untuk manifest |
| `SUPABASE_SERVICE_ROLE_KEY` | Legacy fallback server-side sahaja |
| `SATRIA_SUPABASE_URL` | URL staging yang dimasukkan ke aplikasi guru semasa build |
| `SATRIA_SUPABASE_ANON_KEY` | Anon/publishable key staging untuk aplikasi guru |
| `SATRIA_ADMIN_PANEL_URL` | Domain Admin Panel v3 selepas projek panel tersedia |

Tetapkan key staging ini pada Preview branch yang hendak diuji; jangan ubah nilai Production. Build Vercel menolak deployment jika tetapan utama Supabase tiada. Projek Admin Panel ialah projek berasingan dengan root `admin-panel` dan memerlukan `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, serta `NEXT_PUBLIC_SATRIA_API_URL` yang menunjuk ke API aplikasi utama v3 dalam Production. `NEXT_PUBLIC_SUPABASE_ANON_KEY` kekal sebagai fallback untuk projek lama.

Untuk Preview yang melindungi API dengan Vercel Deployment Protection, jangan matikan perlindungan atau letak token bypass dalam pemboleh ubah `NEXT_PUBLIC_`. Sebaliknya:

1. Dalam projek API Vercel, cipta **Protection Bypass for Automation**.
2. Dalam projek Admin Panel, tetapkan untuk environment **Preview**:
   - `NEXT_PUBLIC_SATRIA_API_MODE=same-origin`
   - `SATRIA_PREVIEW_API_ORIGIN` kepada URL Preview API, contohnya `https://satria-v2-git-feat-emergency-punch-approval-smksdfirst.vercel.app`
   - `SATRIA_PREVIEW_API_BYPASS_SECRET` kepada token bypass API sebagai Secret. Jangan dedahkan atau hantar token ini melalui chat.
3. Redeploy Admin Panel Preview. Proxy `/api/admin/*` dan `/api/account-requests` akan menambah header bypass di server sahaja; akses API dan skop sekolah masih disahkan oleh backend.

Token bypass bersifat rahsia dan hanya untuk projek Preview. Jangan tetapkan token itu dalam Production atau dalam kod pelanggan.

### 2.4 Tetapan Punch Kecemasan dan Supabase Storage

Sebelum menggunakan permohonan punch kecemasan:

1. Pastikan migrasi multi-sekolah dan `supabase/emergency-punch-approval.sql` telah dijalankan.
2. Jalankan `supabase/emergency-selfie-storage.sql` di Supabase SQL Editor. Ia menambah lajur laluan objek dan mencipta bucket `emergency-selfies` yang **private**, dengan had 3 MB dan MIME JPEG sahaja.
3. Pastikan `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` ditetapkan pada projek Vercel aplikasi utama. Secret key kekal di server sahaja; jangan letak dalam browser atau Admin Panel. `SUPABASE_SERVICE_ROLE_KEY` hanya fallback untuk sistem lama.
4. Pastikan GitHub Actions secret `REMINDER_CRON_SECRET` ditetapkan sama dengan nilai di Vercel. Workflow `SATRIA Reminder Scheduler` menggunakan secret sedia ada untuk memanggil pembersihan selfie setiap lima minit.

Selfie dimuat naik ke bucket Supabase private dan hanya dipulangkan oleh API selepas admin disahkan serta skop sekolah diperiksa. Fail tidak lagi boleh dilihat selepas tujuh hari dari masa permohonan dihantar; GitHub Actions memadam fail dan laluan pangkalan data secara automatik. Rekod permohonan dan kehadiran kekal. Pelan percuma Supabase kini menyenaraikan 1 GB file storage; kuota dan harga boleh berubah mengikut pelan semasa. Pastikan ruang mencukupi.

Kelulusan admin merekodkan punch dalam `attendance` menggunakan tarikh dan masa permohonan; jika punch jenis sama sudah direkodkan untuk hari itu, permohonan tidak diluluskan dan rekod sedia ada tidak diubah. Punch biasa kekal menggunakan aliran sedia ada.

### 2.5 Konfigurasi Domain (Penting untuk WebAuthn)

WebAuthn memerlukan **HTTPS** dan domain yang konsisten.

1. Vercel beri domain percuma: `satria-xxx.vercel.app`
2. Kemaskini `js/config.js` → `webauthn.rpId` akan auto guna hostname
3. Untuk domain custom: tambah di Vercel → **Domains**

---

## Langkah 3: Ujian Sistem

### Akaun Default (Selepas schema.sql)

| Role | No KP | Nama |
|------|-------|------|
| Admin | `800101015432` | Admin SATRIA |
| Guru | `850505055678` | Cikgu Ahmad |

### Aliran Ujian

1. Buka `https://your-domain.vercel.app`
2. Masukkan No KP guru
3. Sahkan biometrik (Face ID / Fingerprint)
4. Peranti didaftarkan automatik
5. Benarkan akses **GPS** dan **Kamera**
6. Punch kehadiran dalam radius lokasi

### Pasang PWA

- **Android**: Chrome → Menu → "Add to Home Screen"
- **iPhone**: Safari → Share → "Add to Home Screen"
- **Desktop**: Chrome → ikon install di address bar

---

## Ciri-ciri Utama

### Guru
- Login No KP + biometrik
- Dashboard dengan jam digital, status, GPS
- 2 jenis punch (masuk & keluar sekolah)
- Peta geofencing masa nyata
- Selfie verification
- Mod kecemasan

### Admin
- Dashboard statistik & carta
- Pengurusan guru, lokasi, peranti
- Kelulusan permohonan kecemasan
- Laporan (CSV, Excel, PDF)
- Audit log
- Tetapan sistem

---

## Keperluan Peranti

| Ciri | Keperluan |
|------|-----------|
| Biometrik | HTTPS + peranti dengan Face ID / Fingerprint |
| GPS | Benarkan lokasi dalam browser |
| Kamera | Benarkan kamera untuk selfie |
| Internet | Diperlukan (offline.html untuk ralat rangkaian) |

---

## Keselamatan

- HTTPS wajib (Vercel auto SSL)
- WebAuthn untuk autentikasi biometrik
- Pendaftaran peranti (1 peranti/guru default)
- Geofencing radius
- Selfie verification
- Audit log semua aktiviti
- Input validation & XSS protection
- Headers keselamatan (vercel.json)

> **Nota Production**: Untuk keselamatan tahap enterprise, migrasikan API kritikal ke Supabase Edge Functions dengan service role key.

---

## Penyelesaian Masalah

| Masalah | Penyelesaian |
|---------|-------------|
| Biometrik tidak berfungsi | Pastikan HTTPS, bukan localhost HTTP |
| GPS ditolak | Benarkan lokasi di tetapan browser |
| Punch luar radius | Admin kemaskini koordinat lokasi |
| No KP tidak dijumpai | Admin tambah guru di panel admin |
| Had peranti dicapai | Admin nyahaktifkan peranti lama |

---

## Lesen

Dibangunkan untuk kegunaan sekolah. © 2026 SATRIA.
