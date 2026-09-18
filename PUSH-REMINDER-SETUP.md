# Setup Push Reminder SATRIA

Workflow `.github/workflows/reminder-scheduler.yml` memanggil enjin reminder
setiap lima minit. Enjin menggunakan waktu `Asia/Kuala_Lumpur`, tetapan masa
admin, jadual mingguan dan takwim sekolah untuk menentukan penerima.

## 1. Jalankan migration Supabase

Di Supabase SQL Editor, jalankan sekali:

```sql
-- Kandungan fail ini
supabase/notification-calendar-reminders.sql
```

Migration ini mencipta tetapan reminder, jadual hari mingguan, takwim sekolah,
langganan push dan rekod penghantaran supaya seorang pengguna hanya menerima
satu reminder bagi setiap jenis pada satu hari.

## 2. Tambah environment variables ke projek Vercel User

Projek: `satria-v2` (`https://satria-v2-one.vercel.app`)

Tambah untuk **Production**:

| Nama | Kegunaan |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Akses server ke jadual protected Supabase. |
| `VAPID_SUBJECT` | Contoh: `mailto:admin@sekolah.edu.my`. |
| `VAPID_PUBLIC_KEY` | Kunci awam Web Push. |
| `VAPID_PRIVATE_KEY` | Kunci rahsia Web Push. |
| `REMINDER_CRON_SECRET` | Rentetan rawak sekurang-kurangnya 32 aksara. |

Jana pasangan VAPID sekali sahaja dan simpan dengan selamat:

```bash
npx web-push generate-vapid-keys --json
```

Selepas menambah variables, redeploy projek User di Vercel.

## 3. Tambah GitHub Actions secret

Di repositori GitHub → **Settings** → **Secrets and variables** → **Actions**,
tambah secret bernama `REMINDER_CRON_SECRET`.

Nilainya mesti **sama tepat** dengan `REMINDER_CRON_SECRET` dalam Vercel.
Ia digunakan untuk membenarkan GitHub Actions memanggil `/api/reminders`.

## 4. Aktifkan pada peranti guru

Guru perlu membuka dashboard SATRIA dan membenarkan notifikasi browser sekali.
Sistem akan menyimpan langganan push untuk peranti tersebut. Tanpa langganan
itu, user masih boleh melihat notifikasi dalam aplikasi tetapi tidak menerima
push apabila aplikasi ditutup.

## 5. Uji dan urus melalui Admin Panel

1. Buka `https://satria-admin-panel-beryl.vercel.app`.
2. Pergi ke **Komunikasi → Pengurusan Reminder** untuk ubah masa, mesej dan hari.
3. Pergi ke **Sistem → Pengurusan Takwim** untuk tetapkan cuti atau hari bekerja
   bagi tarikh tertentu.
4. Kembali ke **Pengurusan Reminder** dan gunakan **Hantar Ujian**.

Tetapan tarikh khusus dalam takwim mengatasi jadual hari mingguan. Reminder
hanya dihantar kepada user aktif yang belum punch masuk pada hari tersebut.
