# Konfigurasi Reminder Push SATRIA

## 1. Supabase

Jalankan migration berikut sekali dalam Supabase SQL Editor:

```text
supabase/notification-calendar-reminders.sql
```

Migration ini mencipta konfigurasi reminder, jadual mingguan, takwim sekolah, push subscription, dan rekod delivery unik. Ia juga memasukkan default:

- Guru: 06:50, aktif
- AKP: 07:50, aktif
- Isnin-Jumaat aktif; Sabtu-Ahad tidak aktif

## 2. Vercel app guru

Tetapkan environment variables pada projek Vercel yang menggunakan root repository:

```text
SUPABASE_URL=https://yjlhnmdgdincxtlhkwvw.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<Supabase service role key>
VAPID_SUBJECT=mailto:admin@example.com
VAPID_PUBLIC_KEY=<VAPID public key>
VAPID_PRIVATE_KEY=<VAPID private key>
CRON_SECRET=<random secret>
ADMIN_PANEL_ORIGIN=https://satria-v2-ko88.vercel.app
```

Jana pasangan VAPID secara lokal dengan `npx web-push generate-vapid-keys`. Jangan masukkan private key ke source code atau browser.

Vercel Cron memanggil `/api/reminders` setiap minit apabila projek menggunakan pelan Vercel Pro/Enterprise. Pelan Hobby Vercel menolak deployment untuk cron yang berjalan lebih daripada sekali sehari, jadi cron perlu diaktifkan selepas upgrade plan dengan konfigurasi berikut dalam `vercel.json`:

```json
"crons": [{ "path": "/api/reminders", "schedule": "* * * * *" }]
```

Endpoint hanya menerima cron apabila `CRON_SECRET` dikonfigurasi dan header Authorization sepadan. Tanpa cron aktif, engine masih boleh diuji melalui request scheduler yang diauthorized atau scheduler luaran.

## 3. Vercel admin panel

Pastikan projek admin panel menggunakan:

```text
NEXT_PUBLIC_SUPABASE_URL=https://yjlhnmdgdincxtlhkwvw.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<Supabase anon key>
NEXT_PUBLIC_SATRIA_API_URL=https://satria-v2.vercel.app
```

Admin login mendapatkan sesi server-side daripada `/api/admin/session`. Endpoint reminder dan takwim mengesahkan token sesi itu serta role `admin` di database.

## 4. Operasi

Admin buka menu `Pengurusan Reminder` untuk mengubah masa, mesej, status aktif, hari mingguan, dan ujian push. Menu `Pengurusan Takwim` menyimpan override tarikh; override ini mengatasi jadual mingguan. Untuk menghasilkan push sebenar, guru perlu memberi permission notification pada dashboard dan browser perlu mempunyai subscription aktif.
