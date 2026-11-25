# Manual Penggunaan Guru - SATRIA
## Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran

---

## 1. Pengenalan Sistem

SATRIA adalah sistem kehadiran moden yang menggunakan:
- **Biometrik** (Face ID/Fingerprint) untuk pengesahan pantas
- **GPS** untuk semak lokasi dalam kawasan sekolah
- **Selfie** untuk pengesahan kehadiran
- **PWA** (Progressive Web App) - boleh dipasang seperti aplikasi

### Kelebihan SATRIA
- ✅ Punch kehadiran dari mana-mana dalam kawasan sekolah
- ✅ Rekod automatik tanpa kertas
- ✅ Notifikasi segera untuk peringatan
- ✅ Akses rekod sejarah kehadiran
- ✅ Permohonan cuti/tugas rasmi secara online
- ✅ Berfungsi offline (sebahagian)

### Keperluan Minimum
- **Peranti**: Smartphone (Android/iOS) dengan GPS
- **Browser**: Chrome (Android) atau Safari (iOS)
- **Internet**: Sambungan internet diperlukan
- **Biometrik**: Face ID, Touch ID, atau Fingerprint (optional)
- **Kamera**: Untuk ambil selfie (optional bergantung setting)

---

## 2. Cara Pasang Aplikasi

### 2.1 Pasang di Android

1. Buka **Chrome** di telefon
2. Taip URL sistem SATRIA (contoh: `https://satria-v2.vercel.app`)
3. Tunggu halaman dimuatkan sepenuhnya (logo SATRIA akan muncul)
4. Tekan menu **tiga titik** (⋮) di bahagian atas kanan
5. Pilih **"Add to Home Screen"** atau **"Tambah ke Skrin Utama"**
6. Tekan **"Add"** atau **"Tambah"**
7. Ikon SATRIA akan muncul di skrin utama telefon
8. Tekan ikon SATRIA untuk buka aplikasi

### 2.2 Pasang di iOS (iPhone/iPad)

1. Buka **Safari** di iPhone/iPad
2. Taip URL sistem SATRIA (contoh: `https://satria-v2.vercel.app`)
3. Tunggu halaman dimuatkan sepenuhnya (logo SATRIA akan muncul)
4. Tekan butang **Share** (ikon kotak dengan panah ke atas) di bahagian bawah
5. Pilih **"Add to Home Screen"** atau **"Tambah ke Skrin Utama"**
6. Edit nama jika perlu → Tekan **"Add"** atau **"Tambah"**
7. Ikon SATRIA akan muncul di skrin utama
8. Tekan ikon SATRIA untuk buka aplikasi

### 2.3 Tips Pemasangan
- Pastikan internet stabil semasa pemasangan
- Gunakan WiFi untuk pemasangan pertama
- Izinkan notifikasi browser untuk menerima peringatan
- Izinkan lokasi GPS untuk fungsi punch

---

## 3. Log Masuk

### 3.1 Log Masuk Pertama Kali

1. Buka aplikasi SATRIA dari skrin utama
2. Sistem akan paparkan halaman login
3. Masukkan **No Kad Pengenalan** (12 digit tanpa tanda sempang)
   - Contoh: `850505055678`
   - Sistem akan auto-format kepada `850505-05-55678`
4. Tekan butang **"Log Masuk"**
5. Tunggu sistem menyemak akaun
6. Jika akaun wujud dan aktif, sistem akan tawarkan pendaftaran biometrik

### 3.2 Pendaftaran Biometrik (Pertama Kali)

Setelah login pertama kali, sistem akan tawarkan pendaftaran biometrik:

**Untuk iPhone:**
1. Tekan **"Daftar Sekarang"** jika mendaftar Face ID/Touch ID
2. Ikuti arahan pada skrin untuk scan Face ID atau Touch ID
3. Biometrik akan didaftarkan untuk log masuk pantas pada masa akan datang

**Untuk Android:**
1. Tekan **"Daftar Sekarang"** jika mendaftar Fingerprint/Face Unlock
2. Ikuti arahan pada skrin untuk scan fingerprint atau face
3. Biometrik akan didaftarkan untuk log masuk pantas pada masa akan datang

**Jika Tidak Mahu Daftar:**
- Tekan **"Nanti"** untuk skip
- Boleh daftar kemudian di menu Profil

### 3.3 Log Masuk dengan Biometrik (Pengguna Kembali)

Jika biometrik sudah didaftarkan:

1. Buka aplikasi SATRIA
2. Sistem akan auto-detect pengguna terakhir
3. Tekan **"Sahkan Biometrik"**
4. Scan Face ID/Touch ID/Fingerprint
5. Sistem akan log masuk secara automatik

### 3.4 Log Masuk dengan No KP (Alternatif)

Jika biometrik tidak berfungsi atau tidak mahu guna:

1. Tekan **"Log masuk dengan nombor IC"**
2. Masukkan No Kad Pengenalan
3. Tekan **"Log Masuk"**

### 3.5 Pendaftaran Peranti

- **Kali pertama**: Peranti akan didaftarkan secara automatik
- **Had peranti**: Setiap user dibenarkan maksimum 1 peranti (default)
- **Tukar peranti**: Log keluar dari peranti lama, login di peranti baru
- **Admin boleh**: Tambah had peranti jika perlu

---

## 4. Dashboard Utama

### 4.1 Paparan Dashboard

Setelah log masuk, anda akan melihat:

**Header Atas:**
- Logo sekolah (jika ditetapkan)
- Nama pengguna
- Butang log keluar
- Jam dan tarikh semasa

**Status Kehadiran:**
- Status hari ini (Belum Punch / Hadir / Lewat / Selesai)
- Masa punch masuk/keluar
- Lokasi status (Dalam/Hampir/Luar radius)

**Butang Punch:**
- **Punch Masuk** - Untuk punch masuk sekolah
- **Punch Keluar** - Untuk punch keluar sekolah (aktif selepas punch masuk)

**Butang Tindakan:**
- **Maklum Status** - Untuk permohonan cuti/tugas rasmi
- **Kecemasan** - Untuk permohonan kecemasan

**Rekod Hari Ini:**
- Senarai punch masuk/keluar hari ini
- Status setiap punch (Hadir/Lewat/Luar Radius)

**Peta Lokasi:**
- Peta menunjukkan lokasi sekolah
- Marker menunjukkan keduduan anda
- Radius kawasan sekolah ditunjukkan

**Navigasi Bawah:**
- **Utama** - Dashboard utama
- **Rekod** - Sejarah kehadiran
- **Notifikasi** - Mesej dari admin
- **Profil** - Profil dan tetapan

### 4.2 Status Kehadiran

| Status | Maksud | Warna |
|--------|--------|-------|
| Belum Punch | Belum punch masuk hari ini | Abu-abu |
| Hadir | Punch masuk dalam masa | Hijau |
| Lewat | Punch masuk lewat dari masa | Kuning |
| Luar Radius | Punch di luar kawasan sekolah | Merah |
| Selesai | Sudah punch keluar | Biru |

---

## 5. Punch Kehadiran

### 5.1 Punch Masuk Sekolah

**Syarat:**
- Berada dalam kawasan sekolah (GPS akan semak)
- GPS diaktifkan
- Sambungan internet
- Biometrik (jika diperlukan oleh admin)

**Langkah-langkah:**

1. Pastikan berada **dalam kawasan sekolah**
2. Benarkan akses **GPS** jika diminta oleh browser
3. Tekan butang **"Punch Masuk"**
4. Sistem akan menyemak:
   - Lokasi GPS
   - Peranti berdaftar
   - Biometrik (jika diperlukan)
5. Jika biometrik diperlukan:
   - Scan Face ID/Touch ID/Fingerprint
6. Jika selfie diperlukan:
   - Benarkan akses kamera
   - Ambil selfie yang jelas
7. Sistem akan memproses punch
8. Status akan bertukar kepada:
   - **"Hadir"** - Jika dalam masa
   - **"Lewat"** - Jika lewat dari masa
   - **"Luar Radius"** - Jika di luar kawasan
9. Rekod akan disimpan secara automatik

**Masa Lewat:**
- **Guru**: 7:00 pagi (boleh diubah oleh admin)
- **AKP**: 8:00 pagi (boleh diubah oleh admin)

### 5.2 Punch Keluar Sekolah

**Syarat:**
- Sudah punch masuk hari ini
- Berada dalam kawasan sekolah (GPS akan semak)
- GPS diaktifkan
- Sambungan internet

**Langkah-langkah:**

1. Tekan butang **"Punch Keluar"** (hanya aktif selepas punch masuk)
2. Sistem akan menyemak lokasi GPS
3. Jika selfie diperlukan:
   - Ambil selfie
4. Sistem akan memproses punch keluar
5. Status akan bertukar kepada **"Selesai"**
6. Rekod keluar disimpan

### 5.3 Punch di Luar Kawasan (Kecemasan)

Jika anda berada di luar kawasan sekolah dan perlu punch:

1. Tekan butang **"Punch Masuk"** atau **"Punch Keluar"**
2. Sistem akan detect anda di luar radius
3. Pilihan akan muncul:
   - **"Batal"** - Batalkan punch
   - **"Permohonan Kecemasan"** - Hantar permohonan kecemasan
4. Pilih **"Permohonan Kecemasan"**
5. Masukkan sebab kecemasan
6. Ambil selfie (wajib)
7. Tekan **"Hantar"**
8. Admin akan menerima notifikasi segera
9. Admin akan semak dan luluskan/tolak permohonan

### 5.4 GPS Gagal

Jika GPS gagal atau tidak tersedia:

1. Sistem akan paparkan mesej error
2. Pilihan akan muncul:
   - **"Batal"** - Batalkan punch
   - **"Permohonan Kecemasan"** - Hantar permohonan kecemasan
3. Pilih **"Permohonan Kecemasan"** jika perlu punch segera
4. Masukkan sebab (contoh: GPS tidak berfungsi)
5. Ambil selfie
6. Hantar permohonan

### 5.5 Peringatan Punch Keluar

Sistem akan menghantar peringatan jika belum punch keluar:
- **Jam 5:00 petang**: "Anda sudah punch masuk tetapi belum punch keluar. Sila punch keluar sebelum pulang."
- **Jam 6:00 petang**: "Peringatan: Anda belum punch keluar. Sila punch keluar sekarang."
- **Jam 7:00 petang**: "Akhir peringatan: Anda belum punch keluar hari ini."

Peringatan akan muncul sebagai:
- Notifikasi dalam aplikasi
- Notifikasi browser (jika dibenarkan)

---

## 6. Maklum Status (Cuti/Tugas Rasmi)

### 6.1 Jenis Status

**Cuti:**
- Cuti Rehat Khas
- Cuti Sakit
- Cuti Tanpa Rekod

**Tugas Rasmi:**
- Kursus
- Mesyuarat
- Tugas Rasmi
- Aktiviti Luar
- Lain-lain Urusan

Status tugas atau urusan rasmi tidak menyekat punch masuk dan keluar. Peraturan
lain seperti cuti sekolah, lokasi dan turutan punch masuk sebelum keluar masih
terpakai.

### 6.2 Cara Hantar Permohonan

1. Tekan butang **"Maklum Status"** di dashboard
2. Pilih jenis status:
   - **Cuti** - Untuk cuti
   - **Tugas Rasmi** - Untuk tugas rasmi
3. Pilih sub-jenis (contoh: Cuti Sakit, Kursus)
4. Masukkan **Tarikh Mula**
5. Masukkan **Tarikh Tamat**
6. Masukkan **Sebab** (wajib)
7. Tekan **"Hantar"**
8. Permohonan akan dihantar ke admin
9. Admin akan semak dan luluskan/tolak
10. Status permohonan boleh dilihat di menu Rekod

### 6.3 Status Permohonan

- **Menunggu** - Belum disemak oleh admin
- **Diluluskan** - Diluluskan oleh admin
- **Ditolak** - Ditolak oleh admin

### 6.4 Notifikasi

- Admin akan menerima notifikasi apabila permohonan dihantar
- Anda akan menerima notifikasi apabila permohonan diluluskan/ditolak
- Notifikasi boleh dilihat di menu Notifikasi

---

## 7. Permohonan Kecemasan

### 7.1 Bila Guna Permohonan Kecemasan

Gunakan permohonan kecemasan jika:
- GPS gagal
- Berada di luar kawasan sekolah
- Keadaan kecemasan lain

### 7.2 Cara Hantar Permohonan Kecemasan

1. Tekan butang **"Kecemasan"** di dashboard
2. Masukkan **Sebab Kecemasan** (wajib)
   - Contoh: "GPS tidak berfungsi", "Luar radius kerana urusan rasmi"
3. Tekan **"Hantar"**
4. Ambil selfie (wajib)
5. Permohonan akan dihantar ke admin
6. Admin akan menerima notifikasi segera
7. Admin akan semak dan luluskan/tolak

### 7.3 Status Permohonan

- **Menunggu Pengesahan** - Belum disemak oleh admin
- **Diluluskan** - Diluluskan oleh admin
- **Ditolak** - Ditolak oleh admin

---

## 8. Rekod Kehadiran

### 8.1 Cara Lihat Rekod

1. Tekan menu **"Rekod"** di bahagian bawah
2. Sistem akan paparkan rekod kehadiran
3. Pilih bulan untuk lihat rekod bulan tertentu
4. Lihat semua punch masuk/keluar
5. Lihat status setiap punch

### 8.2 Maklumat Rekod

Setiap rekod akan menunjukkan:
- **Tarikh** - Tarikh punch
- **Masa** - Masa punch
- **Jenis** - Masuk/Keluar
- **Lokasi** - Nama lokasi
- **Status** - Hadir/Lewat/Luar Radius
- **Jarak** - Jarak dari lokasi (meter)

### 8.3 Filter Rekod

- **Bulan** - Pilih bulan untuk lihat rekod bulan tertentu
- **Status** - Filter mengikut status (Hadir/Lewat/Luar Radius)
- **Jenis** - Filter mengikut jenis (Masuk/Keluar)

### 8.4 Export Rekod

- Tekan butang **"Eksport"** untuk muat turun rekod dalam format CSV
- Rekod boleh dibuka dalam Excel atau aplikasi spreadsheet lain

---

## 9. Notifikasi

### 9.1 Cara Lihat Notifikasi

1. Tekan menu **"Notifikasi"** di bahagian bawah
2. Sistem akan paparkan semua mesej dari admin
3. Notifikasi akan ditandai sebagai dibaca secara automatik

### 9.2 Jenis Notifikasi

- **Login Berjaya** - Notifikasi apabila log masuk
- **Punch Berjaya** - Notifikasi apabila punch berjaya
- **Punch Gagal** - Notifikasi apabila punch gagal
- **Luar Radius** - Notifikasi jika di luar radius
- **Permohonan** - Status permohonan cuti/kecemasan
- **Peringatan** - Peringatan punch keluar
- **Pengumuman** - Pengumuman dari admin

### 9.3 Badge Notifikasi

- Jumlah notifikasi belum baca akan ditunjukkan sebagai badge
- Badge akan muncul di menu Notifikasi
- Badge akan hilang apabila semua notifikasi dibaca

---

## 10. Profil

### 10.1 Cara Lihat Profil

1. Tekan menu **"Profil"** di bahagian bawah
2. Sistem akan paparkan maklumat peribadi

### 10.2 Maklumat Profil

- **Nama** - Nama penuh
- **No KP** - Nombor kad pengenalan
- **Jawatan** - Jawatan semasa
- **Kategori** - Guru/AKP/Pentadbir
- **Bahagian/Unit** - Bahagian atau unit
- **Telefon** - Nombor telefon (jika ada)
- **Emel** - Alamat emel (jika ada)

### 10.3 Daftar Semula Biometrik

Jika tukar peranti atau biometrik tidak berfungsi:

1. Di menu Profil, cari bahagian **Biometrik**
2. Tekan **"Daftar Semula Biometrik"**
3. Ikuti arahan untuk scan Face ID/Touch ID/Fingerprint
4. Biometrik baru akan didaftarkan

### 10.4 Log Keluar

1. Tekan butang **"Log Keluar"** di menu Profil
2. Sistem akan paparkan pengesahan
3. Tekan **"Log Keluar"** untuk sahkan
4. Sesi akan ditamatkan
5. Perlu log masuk semula untuk guna sistem

---

## 11. Tips Penting

### 11.1 GPS
- Pastikan GPS diaktifkan sebelum punch
- Tunggu beberapa saat untuk GPS stabil
- GPS lebih tepat di luar bangunan
- GPS mungkin tidak berfungsi di dalam bangunan

### 11.2 Internet
- Sistem memerlukan sambungan internet
- Gunakan WiFi untuk punch jika boleh
- Data mobile juga boleh digunakan
- Pastikan sambungan stabil

### 11.3 Radius
- Punch hanya berjaya dalam radius lokasi sekolah
- Radius default: 100 meter (boleh diubah oleh admin)
- Sistem akan paparkan jarak dari lokasi
- Jika di luar radius, guna permohonan kecemasan

### 11.4 Selfie
- Gambar selfie disimpan untuk pengesahan
- Pastikan muka jelas dan terang
- Elakkan gambar gelap atau kabur
- Selfie wajib untuk permohonan kecemasan

### 11.5 Biometrik
- Jika tukar peranti, daftar semula di menu Profil
- Biometrik hanya berfungsi pada peranti yang sama
- Biometrik memerlukan HTTPS
- Biometrik lebih selamat daripada password

### 11.6 Lewat
- Punch selepas 7:00 (Guru) akan ditandakan lewat
- Punch selepas 8:00 (AKP) akan ditandakan lewat
- Masa lewat boleh diubah oleh admin
- Lewat akan direkodkan dalam sistem

### 11.7 Notifikasi
- Benarkan notifikasi browser untuk menerima peringatan
- Notifikasi akan membantu anda tidak lupa punch
- Notifikasi akan muncul walaupun aplikasi ditutup
- Notifikasi boleh dimatikan dalam tetapan browser

---

## 12. Masalah Biasa & Penyelesaian

### 12.2 Tidak Boleh Punch

**Masalah:** Tekan butang punch tapi tiada reaksi

**Penyelesaian:**
- Pastikan internet aktif
- Refresh halaman (tarik ke bawah)
- Log keluar dan log masuk semula
- Check jika sudah punch hari ini

### 12.3 GPS Gagal

**Masalah:** Sistem paparkan "GPS tidak tersedia"

**Penyelesaian:**
- Aktifkan GPS dalam tetapan telefon
- Benarkan akses lokasi dalam browser
- Tunggu beberapa saat untuk GPS stabil
- Cuba di luar bangunan untuk GPS lebih tepat
- Guna permohonan kecemasan jika GPS masih gagal

### 12.4 Biometrik Gagal

**Masalah:** Face ID/Touch ID/Fingerprint tidak berfungsi

**Penyelesaian:**
- Daftar semula biometrik di menu Profil
- Pastikan biometrik didaftarkan dalam tetapan telefon
- Log masuk dengan No KP untuk sementara
- Daftar semula biometrik selepas log masuk

### 12.5 Peranti Baru

**Masalah:** Tukar telefon, tidak boleh log masuk

**Penyelesaian:**
- Log keluar dari peranti lama
- Log masuk dengan No KP di peranti baru
- Peranti baru akan didaftarkan secara automatik
- Daftar semula biometrik di menu Profil

### 12.6 GPS Tidak Tepat

**Masalah:** Jarak dari lokasi tidak tepat

**Penyelesaian:**
- Tunggu beberapa saat untuk GPS stabil
- Cuba di luar bangunan
- Refresh halaman untuk dapatkan GPS baru
- Check jika lokasi sekolah betul dalam admin panel

### 12.7 Selfie Gagal

**Masalah:** Tidak boleh ambil selfie

**Penyelesaian:**
- Benarkan akses kamera dalam tetapan browser
- Benarkan akses kamera dalam tetapan telefon
- Pastikan kamera berfungsi
- Tutup aplikasi lain yang menggunakan kamera

### 12.8 Luar Radius

**Masalah:** Sistem paparkan "Luar Radius"

**Penyelesaian:**
- Bergerak lebih dekat ke lokasi sekolah
- Check jika radius ditetapkan dengan betul
- Guna permohonan kecemasan jika perlu punch segera
- Hubungi admin jika radius tidak betul

### 12.9 Peringatan Tidak Muncul

**Masalah:** Tidak menerima peringatan punch keluar

**Penyelesaian:**
- Benarkan notifikasi browser
- Benarkan notifikasi dalam tetapan telefon
- Pastikan aplikasi tidak diblokir
- Check tetapan notifikasi dalam menu Profil

### 12.10 Rekod Tidak Muncul

**Masalah:** Rekod punch tidak muncul dalam sejarah

**Penyelesaian:**
- Refresh halaman (tarik ke bawah)
- Check filter bulan yang betul
- Tunggu beberapa saat untuk data sync
- Log keluar dan log masuk semula

---

## 13. Keperluan Peranti

### 13.1 Minimum Requirements

| Ciri | Keperluan Minimum |
|------|-------------------|
| Sistem Operasi | Android 8.0+ / iOS 12.0+ |
| Browser | Chrome (Android) / Safari (iOS) |
| Internet | WiFi atau Data Mobile |
| GPS | GPS built-in |
| Kamera | Kamera belakang/depan |
| Penyimpanan | 50MB+ untuk cache |

### 13.2 Biometrik Requirements

| Ciri | Keperluan |
|------|-----------|
| HTTPS | Wajib untuk biometrik |
| Peranti | Face ID, Touch ID, atau Fingerprint |
| Browser | Browser yang menyokong WebAuthn |
| OS | iOS 12.0+ / Android 8.0+ |

### 13.3 GPS Requirements

| Ciri | Keperluan |
|------|-----------|
| GPS | GPS built-in |
| Lokasi | Benarkan lokasi dalam browser |
| Ketepatan | ±50 meter (optimal) |

### 13.4 Kamera Requirements

| Ciri | Keperluan |
|------|-----------|
| Kamera | Kamera belakang atau depan |
| Resolusi | Minimum 720p |
| Izin | Benarkan akses kamera |

---

## 14. Soalan Lazim (FAQ)

### Q1: Boleh saya punch di luar kawasan sekolah?
**A:** Tidak boleh punch biasa, tetapi boleh hantar permohonan kecemasan yang akan disemak oleh admin.

### Q2: Berapa lama masa punch akan disimpan?
**A:** Rekod punch disimpan selama-lamanya dalam sistem. Admin boleh export rekod bila-bila masa.

### Q3: Boleh saya edit punch jika salah?
**A:** Tidak boleh edit punch sendiri. Hubungi admin jika perlu pembetulan.

### Q4: Berapa banyak peranti boleh saya daftar?
**A:** Default 1 peranti. Admin boleh tambah had jika perlu.

### Q5: Boleh saya guna tablet untuk punch?
**A:** Ya, tablet dengan GPS dan kamera boleh digunakan.

### Q6: Apa yang berlaku jika saya lupa punch keluar?
**A:** Sistem akan hantar peringatan pada jam 5, 6, 7 petang. Rekod akan menunjukkan belum punch keluar.

### Q7: Boleh saya punch untuk hari esok?
**A:** Tidak boleh. Punch hanya untuk hari semasa.

### Q8: Boleh saya punch untuk orang lain?
**A:** Tidak boleh. Setiap punch dikaitkan dengan akaun user yang log masuk.

### Q9: Apa yang berlaku jika internet putus semasa punch?
**A:** Punch akan gagal. Perlu sambungan internet untuk punch berjaya.

### Q10: Boleh saya guna SATRIA di komputer?
**A:** Ya, tetapi GPS mungkin tidak berfungsi dengan baik di komputer desktop.

### Q11: Bagaimana jika saya tukar nombor telefon?
**A:** Tidak perlu tukar dalam sistem. No KP digunakan untuk login, bukan nombor telefon.

### Q12: Boleh saya lihat rekod tahun lepas?
**A:** Ya, boleh pilih bulan dan tahun untuk lihat rekod lama.

### Q13: Apa yang berlaku jika saya berpindah sekolah?
**A:** Admin akan arkibkan akaun anda di sekolah lama dan buat akaun baru di sekolah baru.

### Q14: Boleh saya memadam akaun saya sendiri?
**A:** Tidak boleh. Hanya admin boleh memadam akaun.

### Q15: Bagaimana jika saya lupa No KP?
**A:** Hubungi admin untuk semak No KP anda.

---

## 15. Sokongan Teknikal

### 15.1 Hubungi Admin

Jika menghadapi masalah yang tidak boleh diselesaikan:

1. Hubungi admin sekolah
2. Berikan maklumat:
   - Nama
   - No KP
   - Masalah yang dihadapi
   - Screenshot error (jika ada)
   - Jenis peranti dan browser

### 15.2 Maklumat Teknikal untuk Admin

Jika perlu report masalah kepada admin teknikal:

- **URL Sistem**: `https://satria-v2.vercel.app`
- **Admin Panel**: `https://satria-admin-panel-beryl.vercel.app`
- **Database**: Supabase
- **Framework**: Next.js (Admin Panel), Vanilla JS (Guru App)

### 15.3 Error Messages Biasa

| Error Message | Maksud | Penyelesaian |
|---------------|--------|-------------|
| "GPS tidak tersedia" | GPS tidak aktif atau tidak disokong | Aktifkan GPS, benarkan lokasi |
| "Peranti tidak berdaftar" | Peranti baru belum didaftarkan | Log masuk semula untuk daftar |
| "Biometrik gagal" | Face ID/Touch ID/Fingerprint gagal | Daftar semula biometrik |
| "Luar radius" | Di luar kawasan sekolah | Bergerak ke dalam radius atau guna kecemasan |
| "Sambungan internet gagal" | Tidak ada internet | Check sambungan internet |
| "Kamera tidak tersedia" | Kamera tidak dibenarkan | Benarkan akses kamera |

---

## 16. Keselamatan & Privasi

### 16.1 Data Peribadi

- No KP disimpan dengan selamat dalam database
- Selfie disimpan dalam storage yang selamat
- Lokasi GPS hanya disimpan untuk rekod kehadiran
- Data tidak dikongsi dengan pihak ketiga

### 16.2 Biometrik

- Biometrik disimpan dalam peranti anda, bukan di server
- Biometrik digunakan untuk pengesahan sahaja
- Biometrik tidak boleh diekstrak atau disalin
- Biometrik boleh dipadam bila-bila masa

### 16.3 Sesi

- Sesi tamat selepas 24 jam
- Perlu log masuk semula selepas sesi tamat
- Sesi dikaitkan dengan peranti yang berdaftar
- Log keluar akan tamatkan sesi serta-merta

### 16.4 Audit

- Semua aktiviti direkodkan dalam audit log
- Admin boleh lihat log aktiviti
- Log termasuk: login, punch, permohonan, dll
- Log digunakan untuk keselamatan dan troubleshooting

---

## 17. Update & Maintenance

### 17.1 Update Sistem

- Sistem akan update secara automatik
- Tidak perlu update manual
- Update mungkin mengambil masa beberapa saat
- Refresh halaman jika ada masalah selepas update

### 17.2 Maintenance

- Sistem mungkin down untuk maintenance
- Notifikasi akan diberikan jika ada maintenance
- Maintenance biasanya dilakukan pada waktu luar operasi
- Hubungi admin jika sistem down lama

---

## 18. Ringkasan Pantas

### 18.1 Harian
1. Buka aplikasi
2. Log masuk (biometrik atau No KP)
3. Punch masuk (dalam kawasan sekolah)
4. Punch keluar (sebelum pulang)
5. Log keluar (jika perlu)

### 18.2 Mingguan
1. Semak rekod kehadiran
2. Semak notifikasi
3. Semak profil untuk pastikan maklumat betul

### 18.3 Bulanan
1. Export rekod kehadiran
2. Semak rekod untuk ketepatan
3. Hubungi admin jika ada pembetulan

---

## 19. Kontak & Bantuan

### 19.1 Admin Sekolah
- Hubungi admin sekolah untuk masalah akaun
- Hubungi admin sekolah untuk masalah punch
- Hubungi admin sekolah untuk permohonan cuti

### 19.2 Admin Teknikal
- Hubungi admin teknikal untuk masalah sistem
- Hubungi admin teknikal untuk masalah peranti
- Hubungi admin teknikal untuk masalah internet

---

## 20. Appendix

### 20.1 Istilah

| Istilah | Maksud |
|---------|--------|
| Punch | Rekod kehadiran masuk/keluar |
| Biometrik | Face ID, Touch ID, Fingerprint |
| GPS | Global Positioning System |
| Radius | Kawasan sekeliling lokasi |
| PWA | Progressive Web App |
| RLS | Row Level Security |
| WebAuthn | Web Authentication API |

### 20.2 Singkatan

| Singkatan | Maksud |
|----------|--------|
| AKP | Anggota Kumpulan Perkhidmatan |
| GPS | Global Positioning System |
| PWA | Progressive Web App |
| RLS | Row Level Security |
| SQL | Structured Query Language |

---

**Versi Manual:** 2.0  
**Tarikh Kemaskini:** 13 Julai 2026  
**Versi Sistem:** SATRIA V.2.0

---

© 2026 SATRIA - Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran

### 1. Log Masuk

1. Buka aplikasi SATRIA dari skrin utama
2. Masukkan **No Kad Pengenalan** (tanpa tanda sempang)
3. Tekan **"Log Masuk"**
4. Sahkan biometrik:
   - **iPhone**: Gunakan Face ID atau Touch ID
   - **Android**: Gunakan Fingerprint atau Face Unlock (Android tidak menggunakan Face ID)
5. Peranti akan didaftarkan secara automatik (kali pertama sahaja)

### 2. Punch Masuk Sekolah

1. Pastikan berada **dalam kawasan sekolah** (GPS akan semak)
2. Benarkan akses **GPS** jika diminta
3. Tekan butang **"Punch Masuk"**
4. Ambil **selfie** jika diminta (untuk pengesahan)
5. Status akan bertukar kepada **"Hadir"** atau **"Lewat"**
6. Rekod akan disimpan secara automatik

### 3. Punch Keluar Sekolah

1. Tekan butang **"Punch Keluar"** (hanya aktif selepas punch masuk)
2. Ambil selfie jika diminta
3. Status akan bertukar kepada **"Selesai"**
4. Rekod keluar disimpan

### 4. Maklum Status (Cuti/Tugas Rasmi)

1. Tekan butang **"Maklum Status"**
2. Pilih jenis: **Cuti** atau **Tugas Rasmi**
3. Masukkan tarikh mula dan tamat
4. Masukkan sebab
5. Tekan **"Hantar"**
6. Admin akan semak dan kelulusan

### 5. Permohonan Kecemasan

1. Tekan butang **"Kecemasan"**
2. Masukkan sebab kecemasan
3. Tekan **"Hantar"**
4. Admin akan menerima notifikasi segera

### 6. Lihat Rekod Kehadiran

1. Tekan menu **"Rekod"** di bahagian bawah
2. Pilih bulan untuk lihat rekod
3. Lihat semua punch masuk/keluar
4. Lihat status (Hadir/Lewat/Luar Radius)

### 7. Notifikasi

1. Tekan menu **"Notifikasi"** di bahagian bawah
2. Lihat semua mesej dari admin
3. Notifikasi akan ditandai sebagai dibaca secara automatik

### 8. Profil

1. Tekan menu **"Profil"** di bahagian bawah
2. Lihat maklumat peribadi
3. Daftar semula biometrik jika tukar peranti
4. Log keluar dari sistem

## Tips Penting

- **GPS**: Pastikan GPS diaktifkan sebelum punch
- **Internet**: Sistem memerlukan sambungan internet
- **Radius**: Punch hanya berjaya dalam radius lokasi sekolah
- **Selfie**: Gambar selfie disimpan untuk pengesahan
- **Biometrik**: Jika tukar peranti, daftar semula di menu Profil
- **Lewat**: Punch selepas 7:00 (Guru) atau 8:00 (AKP) akan ditandakan lewat

## Masalah Biasa

| Masalah | Penyelesaian |
|---------|-------------|
| Tidak boleh punch | Pastikan GPS aktif dan dalam radius sekolah |
| Biometrik gagal | Daftar semula di menu Profil |
| Peranti baru | Log masuk semula, peranti akan didaftarkan automatik |
| GPS tidak tepat | Tunggu beberapa saat untuk GPS stabil |
| Selfie gagal | Benarkan akses kamera di tetapan |

## Keperluan Peranti

| Ciri | Keperluan |
|------|-----------|
| Biometrik | HTTPS + peranti dengan Face ID / Fingerprint |
| GPS | Benarkan lokasi dalam browser |
| Kamera | Benarkan kamera untuk selfie |
| Internet | Diperlukan untuk punch dan data |

---

© 2026 SATRIA - Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran
