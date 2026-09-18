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
SUPABASE_URL=https://nwteasmqpclaequuzdbl.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<Supabase service role key>
VAPID_SUBJECT=mailto:admin@example.com
VAPID_PUBLIC_KEY=<VAPID public key>
VAPID_PRIVATE_KEY=<VAPID private key>
REMINDER_CRON_SECRET=<random secret>
ADMIN_PANEL_ORIGIN=https://satria-admin-panel-beryl.vercel.app
```

Jana pasangan VAPID secara lokal dengan `npx web-push generate-vapid-keys`. Jangan masukkan private key ke source code atau browser.

## 3. Scheduler production: GitHub Actions

SATRIA menggunakan workflow `.github/workflows/reminder-scheduler.yml` sebagai scheduler luaran. Ia memanggil endpoint setiap 5 minit. GitHub Actions boleh mengalami sedikit kelewatan jadual, jadi endpoint sendiri menentukan sama ada masa reminder daripada database sudah tercapai. Reminder tidak bergantung kepada browser atau aplikasi SATRIA yang terbuka.

Langkah setup:

1. Di Vercel project app guru, tambah `REMINDER_CRON_SECRET` dengan nilai rawak yang panjang.
2. Di GitHub repository `sekolah-10240-hub/satria-v2`, buka **Settings → Secrets and variables → Actions → New repository secret**.
3. Namakan secret itu `REMINDER_CRON_SECRET` dan gunakan nilai yang sama seperti di Vercel.
4. Push workflow ini ke branch `main`; GitHub Actions akan menjalankannya automatik setiap 5 minit.
5. Untuk ujian manual, buka tab **Actions → SATRIA Reminder Scheduler → Run workflow**.

Request yang dihantar:

```text
GET https://satria-v2-one.vercel.app/api/reminders
Authorization: Bearer <REMINDER_CRON_SECRET>
```

Endpoint menolak request tanpa secret (`401`) dan menolak deployment yang belum mempunyai secret (`503`). Secret tidak disimpan dalam source code atau GitHub workflow.

Vercel Cron hanya diperlukan jika projek dinaik taraf ke Pro/Enterprise. Pelan Hobby Vercel menolak cron yang berjalan lebih daripada sekali sehari. Jika menggunakan Vercel Pro/Enterprise, konfigurasi alternatifnya ialah:

```json
"crons": [{ "path": "/api/reminders", "schedule": "* * * * *" }]
```

Endpoint hanya menerima scheduler apabila `REMINDER_CRON_SECRET` dikonfigurasi dan header Authorization sepadan.

Ujian selamat tanpa menghantar push sebenar:

```bash
curl --fail -H "Authorization: Bearer $REMINDER_CRON_SECRET" \
	"https://satria-v2-one.vercel.app/api/reminders?dry_run=1"
```

`dry_run=1` hanya membaca konfigurasi, takwim, status punch, dan subscription. Ia tidak menulis delivery log, tidak mencipta notifikasi, dan tidak menghantar push.

## 4. Vercel admin panel

Pastikan projek admin panel menggunakan:

```text
NEXT_PUBLIC_SUPABASE_URL=https://nwteasmqpclaequuzdbl.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<Supabase anon key>
NEXT_PUBLIC_SATRIA_API_URL=https://satria-v2.vercel.app
```

Admin login mendapatkan sesi server-side daripada `/api/admin/session`. Endpoint reminder dan takwim mengesahkan token sesi itu serta role `admin` di database.

## 5. Operasi

Admin buka menu `Pengurusan Reminder` untuk mengubah masa, mesej, status aktif, hari mingguan, dan ujian push. Menu `Pengurusan Takwim` menyimpan override tarikh; override ini mengatasi jadual mingguan. Untuk menghasilkan push sebenar, guru perlu memberi permission notification pada dashboard dan browser perlu mempunyai subscription aktif.
