# Panduan Edaran SATRIA untuk Sekolah

> Pakej ini ialah templat kod sahaja. Ia tidak mengandungi pangkalan data, akaun sekolah, `.env`, atau backup. Setiap sekolah mesti menggunakan projek Supabase dan akaun hosting sendiri. Jangan sambungkan sekolah lain ke pangkalan data SATRIA asal.

## 1. Cipta repository GitHub sekolah

1. Muat turun dan ekstrak `SATRIA-Template-Sekolah.zip`.
2. Cipta repository baru dalam akaun GitHub sekolah. Pilih Private jika kod hanya untuk kegunaan sekolah itu.
3. Muat naik kandungan folder `SATRIA-Template-Sekolah` ke repository baru. Pastikan `index.html`, `package.json`, `api/` dan `admin-panel/` berada di aras utama repository.
4. Jangan muat naik `.env.local`, kunci Supabase, atau kunci push ke GitHub.

## 2. Cipta pangkalan data sekolah

1. Cipta projek Supabase baru milik sekolah. Jangan gunakan projek Supabase sekolah lain.
2. Dalam SQL Editor projek baru, jalankan `supabase/schema.sql`, kemudian `supabase/policies-anon.sql`.
3. Tambah akaun admin sekolah sendiri dalam jadual `users` sebelum login. Contoh SQL di bawah mesti diubah kepada nama dan nombor kad pengenalan admin sekolah:

```sql
INSERT INTO users (nama, no_kp, jawatan, role, status)
VALUES ('Nama Admin Sekolah', 'NO_KP_12_DIGIT', 'Pentadbir Sistem', 'admin', 'aktif');
```

4. Tambah lokasi sekolah melalui panel admin dan semak nama sekolah serta tetapan sebelum digunakan.
5. Jalankan migration SQL tambahan hanya jika ciri yang diperlukan belum tersedia dalam skema asas. Baca fail SQL sebelum menjalankannya.

## 3. Sambungkan aplikasi guru

Dalam `js/config.js`, masukkan URL dan anon/public key daripada projek Supabase sekolah itu sahaja, dan tetapkan `app.adminPanelUrl` kepada domain panel admin sekolah. Jangan sekali-kali masukkan `service_role` key ke dalam fail frontend.

Apabila deploy aplikasi guru di Vercel, import repository GitHub sekolah. Gunakan konfigurasi projek SATRIA utama di root repository. Tetapkan environment variables berikut dalam Vercel:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server sahaja, rahsiakan)
- `ADMIN_PANEL_ORIGIN` (URL deployment panel admin sekolah)

URL deployment guru perlu digunakan untuk `NEXT_PUBLIC_SATRIA_API_URL` pada aplikasi panel admin.

## 4. Deploy panel admin

1. Cipta satu lagi projek Vercel daripada repository yang sama.
2. Tetapkan Root Directory kepada `admin-panel` dan deploy sebagai aplikasi Next.js.
3. Tetapkan environment variables panel admin:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SATRIA_API_URL` (URL aplikasi guru sekolah ini)

Pastikan domain panel admin yang digunakan sepadan dengan `ADMIN_PANEL_ORIGIN` pada projek guru.

## 5. Jalankan secara lokal

Perlu Node.js 22 atau lebih baru. Cipta `.env.local` di root repository dengan tetapan projek sekolah:

```dotenv
SUPABASE_URL=https://PROJECT-REF.supabase.co
SUPABASE_ANON_KEY=KUNCI_ANON_PUBLIC
SUPABASE_SERVICE_ROLE_KEY=KUNCI_SERVICE_ROLE_RAHSIA
ADMIN_PANEL_ORIGIN=http://localhost:3000
```

Jalankan dalam dua terminal:

```sh
npm install
npm run dev
```

```sh
cd admin-panel
npm install
cd ..
npm run dev:admin
```

Aplikasi guru dibuka di `http://localhost:3001` dan panel admin di `http://localhost:3000`. Gunakan hanya pangkalan data ujian jika mahu mencuba tindakan yang menulis data.

## 6. Tanggungjawab sekolah

Setiap sekolah mengurus repository GitHub, Supabase, Vercel, domain, akaun admin, data guru, backup dan keselamatan sendiri. Simpan semua kunci rahsia dalam Environment Variables hosting atau fail lokal yang tidak dimuat naik ke GitHub. Uji login, GPS, kamera, kehadiran dan laporan sebelum digunakan secara rasmi.