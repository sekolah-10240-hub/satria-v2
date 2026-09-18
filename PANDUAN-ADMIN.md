# Manual Penggunaan Admin - SATRIA
## Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran

---

## 1. Pengenalan Sistem

SATRIA Admin Panel adalah sistem pengurusan kehadiran yang membolehkan admin:
- **Urus Pengguna** - Tambah, edit, dan padam akaun guru/AKP
- **Pantau Kehadiran** - Lihat kehadiran masa nyata dan sejarah
- **Luluskan Permohonan** - Kelulusan cuti, tugas rasmi, dan kecemasan
- **Konfigurasi Sistem** - Tetapan lokasi, radius, masa lewat, dll
- **Jana Laporan** - Export data kehadiran untuk analisis
- **Hantar Notifikasi** - Pengumuman kepada semua pengguna

### Kelebihan Admin Panel
- ✅ Pantau kehadiran semua staf dalam satu paparan
- ✅ Kelulusan permohonan secara online
- ✅ Rekod automatik tanpa kertas
- ✅ Export data untuk laporan
- ✅ Konfigurasi sistem fleksibel
- ✅ Notifikasi segera untuk permohonan

### Keperluan Minimum
- **Peranti**: Komputer (Desktop/Laptop) atau Tablet
- **Browser**: Chrome, Edge, Firefox, atau Safari (versi terkini)
- **Internet**: Sambungan internet stabil
- **Resolusi Skrin**: Minimum 1366x768 (disarankan 1920x1080)
- **Akses**: Akses admin diperlukan

---

## 2. Akses Admin Panel

### 2.1 URL Admin Panel

1. Buka browser di komputer
2. Taip URL Admin Panel: `https://satria-admin-panel-beryl.vercel.app`
3. Tunggu halaman dimuatkan sepenuhnya
4. Sistem akan paparkan halaman login admin

### 2.2 Log Masuk Admin

1. Masukkan **Email Admin** yang didaftarkan
2. Masukkan **Kata Laluan**
3. Tekan butang **"Log Masuk"**
4. Sistem akan menyemak kelayakan admin
5. Jika berjaya, akan diarahkan ke Dashboard Admin

### 2.3 Kelayakan Admin

- **Super Admin** - Akses penuh kepada semua fungsi
- **Admin Biasa** - Akses terhad kepada fungsi tertentu
- **Admin Viewer** - Hanya boleh lihat data (tidak boleh edit)

### 2.4 Keselamatan Admin

- Gunakan kata laluan yang kuat (minimum 8 aksara)
- Tidak berkongsi kelayakan admin dengan orang lain
- Log keluar selepas selesai menggunakan sistem
- Tukar kata laluan secara berkala

---

## 3. Dashboard Admin

### 3.1 Paparan Dashboard

Setelah log masuk, anda akan melihat:

**Header Atas:**
- Logo sekolah (jika ditetapkan)
- Nama admin
- Butang log keluar
- Jam dan tarikh semasa

**Statistik Hari Ini:**
- Jumlah staf aktif
- Staf sudah punch masuk
- Staf belum punch masuk
- Staf lewat hari ini
- Staf pada cuti/tugas rasmi

**Statistik Bulan Ini:**
- Kehadiran keseluruhan (%)
- Jumlah kehadiran
- Jumlah ketidakhadiran
- Jumlah lewat
- Jumlah cuti diluluskan

**Pantauan Masa Nyata:**
- Senarai staf yang baru punch masuk
- Senarai staf yang baru punch keluar
- Permohonan baharu (menunggu kelulusan)

**Navigasi Kiri:**
- **Dashboard** - Paparan utama
- **Pengguna** - Urus pengguna
- **Kehadiran** - Rekod kehadiran
- **Permohonan** - Kelulusan permohonan
- **Laporan** - Export laporan
- **Tetapan** - Konfigurasi sistem
- **Notifikasi** - Hantar pengumuman
- **Audit Log** - Log aktiviti

### 3.2 Widget Dashboard

**Widget Kehadiran Hari Ini:**
- Carta pai menunjukkan status kehadiran
- Warna: Hijau (Hadir), Kuning (Lewat), Merah (Belum Punch), Abu-abu (Cuti)

**Widget Permohonan Menunggu:**
- Jumlah permohonan cuti menunggu
- Jumlah permohonan kecemasan menunggu
- Link terus ke halaman permohonan

**Widget Aktiviti Terkini:**
- 10 aktiviti terakhir dalam sistem
- Termasuk: punch masuk/keluar, permohonan, dll

---

## 4. Urus Pengguna

### 4.1 Senarai Pengguna

1. Tekan menu **"Pengguna"** di navigasi kiri
2. Sistem akan paparkan senarai semua pengguna
3. Setiap pengguna menunjukkan:
   - Nama
   - No KP
   - Jawatan
   - Kategori (Guru/AKP/Pentadbir)
   - Status (Aktif/Tidak Aktif)
   - Tarikh daftar

### 4.2 Tambah Pengguna Baru

1. Tekan butang **"Tambah Pengguna"**
2. Isi maklumat pengguna:
   - **Nama Penuh** (wajib)
   - **No Kad Pengenalan** (wajib, 12 digit)
   - **Jawatan** (wajib)
   - **Kategori** (Guru/AKP/Pentadbir)
   - **Emel** (optional)
   - **No Telefon** (optional)
   - **Bahagian/Unit** (optional)
3. Tekan **"Simpan"**
4. Pengguna baru akan ditambah ke sistem
5. Beritahu pengguna tentang No KP untuk log masuk

### 4.3 Edit Pengguna

1. Cari pengguna dalam senarai
2. Tekan butang **"Edit"** pada baris pengguna
3. Ubah maklumat yang diperlukan
4. Tekan **"Simpan"**
5. Maklumat pengguna akan dikemaskini

### 4.4 Padam Pengguna

1. Cari pengguna dalam senarai
2. Tekan butang **"Padam"** pada baris pengguna
3. Sistem akan paparkan pengesahan
4. Tekan **"Ya, Padam"** untuk sahkan
5. Pengguna akan dipadam dari sistem
6. **Nota**: Rekod kehadiran pengguna akan kekal

### 4.5 Aktif/Tidak Aktif Pengguna

1. Cari pengguna dalam senarai
2. Tekan butang **"Toggle Status"**
3. Status akan bertukar antara Aktif/Tidak Aktif
4. Pengguna tidak aktif tidak boleh log masuk

### 4.6 Reset Kata Laluan

Jika pengguna lupa kata laluan atau perlu reset:

1. Cari pengguna dalam senarai
2. Tekan butang **"Reset Kata Laluan"**
3. Sistem akan menjana kata laluan sementara
4. Berikan kata laluan sementara kepada pengguna
5. Pengguna perlu tukar kata laluan pada log masuk pertama

### 4.7 Carian Pengguna

- Gunakan kotak carian di bahagian atas senarai
- Cari mengikut: Nama, No KP, atau Jawatan
- Hasil carian akan muncul secara masa nyata

---

## 5. Pantau Kehadiran

### 5.1 Lihat Kehadiran Hari Ini

1. Tekan menu **"Kehadiran"** di navigasi kiri
2. Pilih tab **"Hari Ini"**
3. Sistem akan paparkan kehadiran hari ini:
   - Senarai semua staf
   - Status kehadiran (Hadir/Lewat/Belum Punch/Cuti)
   - Masa punch masuk/keluar
   - Lokasi punch
   - Jarak dari lokasi sekolah

### 5.2 Lihat Kehadiran Sejarah

1. Tekan menu **"Kehadiran"** di navigasi kiri
2. Pilih tab **"Sejarah"**
3. Pilih tarikh atau julat tarikh
4. Sistem akan paparkan kehadiran untuk tarikh dipilih
5. Boleh filter mengikut:
   - Kategori (Guru/AKP)
   - Status (Hadir/Lewat/Luar Radius)
   - Bahagian/Unit

### 5.3 Detail Kehadiran Individu

1. Klik pada nama staf dalam senarai kehadiran
2. Sistem akan paparkan detail lengkap:
   - Maklumat peribadi
   - Sejarah kehadiran lengkap
   - Statistik kehadiran (bulan/tahun)
   - Rekod cuti/tugas rasmi
   - Rekod kecemasan

### 5.4 Status Kehadiran

| Status | Maksud | Warna |
|--------|--------|-------|
| Hadir | Punch masuk dalam masa | Hijau |
| Lewat | Punch masuk lewat dari masa | Kuning |
| Luar Radius | Punch di luar kawasan sekolah | Merah |
| Belum Punch | Belum punch masuk hari ini | Abu-abu |
| Cuti | Pada cuti diluluskan | Biru |
| Tugas Rasmi | Pada tugas rasmi diluluskan | Ungu |
| Selesai | Sudah punch keluar | Biru Tua |

### 5.5 Filter Kehadiran

- **Tarikh** - Pilih tarikh atau julat tarikh
- **Kategori** - Filter mengikut Guru/AKP/Pentadbir
- **Status** - Filter mengikut status kehadiran
- **Bahagian/Unit** - Filter mengikut bahagian
- **Nama** - Cari mengikut nama staf

---

## 6. Kelulusan Permohonan

### 6.1 Jenis Permohonan

**Cuti:**
- Cuti Rehat Khas
- Cuti Sakit
- Cuti Tanpa Rekod

**Tugas Rasmi:**
- Kursus
- Mesyuarat
- Tugas Rasmi
- Aktiviti Luar

**Kecemasan:**
- Punch kecemasan (luar radius/GPS gagal)

### 6.2 Lihat Permohonan Menunggu

1. Tekan menu **"Permohonan"** di navigasi kiri
2. Sistem akan paparkan senarai permohonan
3. Permohonan akan ditandai dengan status:
   - **Menunggu** - Belum disemak
   - **Diluluskan** - Diluluskan oleh admin
   - **Ditolak** - Ditolak oleh admin

### 6.3 Luluskan Permohonan

1. Cari permohonan dengan status **"Menunggu"**
2. Tekan butang **"Lihat Detail"**
3. Semak maklumat permohonan:
   - Nama staf
   - Jenis permohonan
   - Tarikh mula dan tamat
   - Sebab
   - Bukti (jika ada)
4. Tekan butang **"Luluskan"**
5. Masukkan catatan (optional)
6. Tekan **"Sahkan"**
7. Staf akan menerima notifikasi kelulusan

### 6.4 Tolak Permohonan

1. Cari permohonan dengan status **"Menunggu"**
2. Tekan butang **"Lihat Detail"**
3. Semak maklumat permohonan
4. Tekan butang **"Tolak"**
5. Masukkan sebab penolakan (wajib)
6. Tekan **"Sahkan"**
7. Staf akan menerima notifikasi penolakan

### 6.5 Kelulusan Kecemasan

Permohonan kecemasan memerlukan perhatian segera:

1. Notifikasi akan muncul di dashboard
2. Tekan notifikasi untuk lihat detail
3. Semak:
   - Sebab kecemasan
   - Selfie (wajib)
   - Lokasi GPS (jika ada)
4. Luluskan atau tolak berdasarkan justifikasi
5. Staf akan menerima notifikasi segera

### 6.6 Sejarah Permohonan

1. Tekan menu **"Permohonan"**
2. Pilih tab **"Sejarah"**
3. Lihat semua permohonan (lulus/tolak)
4. Filter mengikut:
   - Jenis permohonan
   - Status
   - Tarikh
   - Nama staf

---

## 7. Tetapan Sistem

### 7.1 Tetapan Lokasi Sekolah

1. Tekan menu **"Tetapan"** di navigasi kiri
2. Pilih tab **"Lokasi"**
3. Masukkan koordinat GPS sekolah:
   - **Latitud** (contoh: 3.123456)
   - **Longitud** (contoh: 101.123456)
4. Masukkan **Nama Lokasi** (contoh: SMK Example)
5. Masukkan **Alamat** (optional)
6. Tekan **"Simpan"**

**Cara Dapatkan Koordinat GPS:**
- Buka Google Maps
- Klik pada lokasi sekolah
- Koordinat akan muncul di bahagian bawah
- Salin latitud dan longitud

### 7.2 Tetapan Radius

1. Tekan menu **"Tetapan"**
2. Pilih tab **"Radius"**
3. Masukkan **Radius dalam meter** (default: 100)
4. Tekan **"Simpan"**

**Tips Radius:**
- 100 meter: Sesuai untuk sekolah kecil
- 200 meter: Sesuai untuk sekolah sederhana
- 300 meter+: Sesuai untuk sekolah besar dengan banyak bangunan

### 7.3 Tetapan Masa Lewat

1. Tekan menu **"Tetapan"**
2. Pilih tab **"Masa Lewat"**
3. Masukkan masa lewat untuk setiap kategori:
   - **Guru**: 7:00 pagi (default)
   - **AKP**: 8:00 pagi (default)
   - **Pentadbir**: 7:30 pagi (optional)
4. Tekan **"Simpan"**

### 7.4 Tetapan Biometrik

1. Tekan menu **"Tetapan"**
2. Pilih tab **"Biometrik"**
3. Pilih tetapan:
   - **Wajib Biometrik untuk Punch**: Ya/Tidak
   - **Wajib Selfie untuk Punch**: Ya/Tidak
   - **Wajib Selfie untuk Kecemasan**: Ya (default)
4. Tekan **"Simpan"**

### 7.5 Tetapan Peranti

1. Tekan menu **"Tetapan"**
2. Pilih tab **"Peranti"**
3. Masukkan **Maksimum Peranti Per User** (default: 1)
4. Tekan **"Simpan"**

### 7.6 Tetapan Notifikasi

1. Tekan menu **"Tetapan"**
2. Pilih tab **"Notifikasi"**
3. Pilih tetapan:
   - **Hantar notifikasi punch keluar**: Ya/Tidak
   - **Masa peringatan 1**: 5:00 petang (default)
   - **Masa peringatan 2**: 6:00 petang (default)
   - **Masa peringatan 3**: 7:00 petang (default)
4. Tekan **"Simpan"**

### 7.7 Tetapan Sekolah

1. Tekan menu **"Tetapan"**
2. Pilih tab **"Sekolah"**
3. Masukkan maklumat sekolah:
   - **Nama Sekolah** (wajib)
   - **Kod Sekolah** (optional)
   - **Alamat** (optional)
   - **Telefon** (optional)
   - **Emel** (optional)
4. Muat naik **Logo Sekolah** (optional)
5. Tekan **"Simpan"**

---

## 8. Laporan & Export

### 8.1 Export Kehadiran Harian

1. Tekan menu **"Laporan"** di navigasi kiri
2. Pilih tab **"Kehadiran"**
3. Pilih tarikh atau julat tarikh
4. Pilih format export:
   - **CSV** - Untuk Excel
   - **PDF** - Untuk cetakan
5. Tekan **"Export"**
6. Fail akan dimuat turun secara automatik

### 8.2 Export Kehadiran Bulanan

1. Tekan menu **"Laporan"**
2. Pilih tab **"Kehadiran"**
3. Pilih bulan dan tahun
4. Pilih format export
5. Tekan **"Export"**

### 8.3 Export Laporan Cuti

1. Tekan menu **"Laporan"**
2. Pilih tab **"Cuti"**
3. Pilih julat tarikh
4. Pilih status (Semua/Diluluskan/Ditolak)
5. Tekan **"Export"**

### 8.4 Export Laporan Lewat

1. Tekan menu **"Laporan"**
2. Pilih tab **"Lewat"**
3. Pilih julat tarikh
4. Pilih kategori (Guru/AKP/Semua)
5. Tekan **"Export"**

### 8.5 Export Laporan Statistik

1. Tekan menu **"Laporan"**
2. Pilih tab **"Statistik"**
3. Pilih bulan dan tahun
4. Pilih jenis statistik:
   - Kehadiran keseluruhan
   - Kehadiran mengikut kategori
   - Kehadiran mengikut bahagian
5. Tekan **"Export"**

---

## 9. Notifikasi & Pengumuman

### 9.1 Hantar Pengumuman

1. Tekan menu **"Notifikasi"** di navigasi kiri
2. Tekan butang **"Hantar Pengumuman"**
3. Masukkan maklumat:
   - **Tajuk** (wajib)
   - **Mesej** (wajib)
   - **Sasaran** (Semua/Guru/AKP/Pentadbir)
4. Pilih **Prioriti**:
   - **Normal** - Pengumuman biasa
   - **Penting** - Pengumuman penting
   - **Kecemasan** - Pengumuman kecemasan
5. Tekan **"Hantar"**
6. Semua pengguna sasaran akan menerima notifikasi

### 9.2 Lihat Sejarah Notifikasi

1. Tekan menu **"Notifikasi"**
2. Sistem akan paparkan sejarah pengumuman
3. Setiap pengumuman menunjukkan:
   - Tajuk
   - Mesej
   - Tarikh hantar
   - Sasaran
   - Status (Dihantar/Gagal)

### 9.3 Notifikasi Automatik

Sistem akan menghantar notifikasi automatik untuk:
- Permohonan baharu (kepada admin)
- Kelulusan permohonan (kepada staf)
- Penolakan permohonan (kepada staf)
- Peringatan punch keluar (kepada staf)

---

## 10. Audit Log

### 10.1 Lihat Audit Log

1. Tekan menu **"Audit Log"** di navigasi kiri
2. Sistem akan paparkan semua aktiviti sistem
3. Setiap log menunjukkan:
   - Tarikh dan masa
   - Pengguna (jika ada)
   - Aktiviti
   - Detail
   - IP Address

### 10.2 Jenis Aktiviti yang Direkodkan

- Log masuk/keluar
- Tambah pengguna
- Edit pengguna
- Padam pengguna
- Punch masuk/keluar
- Hantar permohonan
- Luluskan permohonan
- Tolak permohonan
- Ubah tetapan
- Hantar pengumuman

### 10.3 Filter Audit Log

- **Tarikh** - Filter mengikut tarikh
- **Pengguna** - Filter mengikut pengguna
- **Aktiviti** - Filter mengikut jenis aktiviti
- **IP Address** - Filter mengikut IP

---

## 11. Tips Penting untuk Admin

### 11.1 Urus Pengguna
- Sentiasa sahkan No KP sebelum tambah pengguna
- Pastikan kategori pengguna betul (Guru/AKP)
- Deaktifkan pengguna yang tidak aktif
- Reset kata laluan hanya apabila perlu

### 11.2 Kelulusan Permohonan
- Semak permohonan dengan teliti sebelum lulus
- Berikan sebab penolakan yang jelas
- Luluskan permohonan kecemasan dengan segera
- Simpan rekod kelulusan untuk rujukan

### 11.3 Tetapan Sistem
- Tetapkan radius yang sesuai dengan saiz sekolah
- Semak koordinat GPS untuk ketepatan
- Ubah masa lewat mengikut keperluan sekolah
- Uji tetapan sebelum aktifkan

### 11.4 Keselamatan
- Tukar kata laluan admin secara berkala
- Jangan berkongsi kelayakan admin
- Log keluar selepas guna sistem
- Pantau audit log untuk aktiviti mencurigakan

### 11.5 Laporan
- Export laporan secara berkala (bulanan)
- Simpan backup laporan untuk rekod
- Gunakan laporan untuk analisis kehadiran
- Kongsi laporan dengan pihak pengurusan

---

## 12. Masalah Biasa & Penyelesaian

### 12.1 Tidak Boleh Log Masuk

**Masalah:** Gagal log masuk ke admin panel

**Penyelesaian:**
- Pastikan email dan kata laluan betul
- Reset kata laluan jika lupa
- Check jika akaun admin masih aktif
- Hubungi super admin jika perlu

### 12.2 Pengguna Tidak Boleh Log Masuk

**Masalah:** Staf tidak boleh log masuk ke aplikasi

**Penyelesaian:**
- Pastikan No KP betul
- Check jika akaun pengguna aktif
- Reset kata laluan pengguna
- Pastikan peranti didaftarkan

### 12.3 GPS Tidak Tepat

**Masalah:** Staf complain GPS tidak tepat

**Penyelesaian:**
- Semak koordinat lokasi sekolah
- Tambah radius jika perlu
- Beritahu staf untuk guna GPS di luar bangunan
- Check jika lokasi sekolah betul di Google Maps

### 12.4 Permohonan Tidak Muncul

**Masalah:** Permohonan staf tidak muncul di admin panel

**Penyelesaian:**
- Refresh halaman admin panel
- Check filter tarikh yang betul
- Pastikan staf sudah hantar permohonan
- Check sambungan internet

### 12.5 Export Gagal

**Masalah:** Gagal export laporan

**Penyelesaian:**
- Pastikan pilih tarikh yang betul
- Check jika ada data untuk export
- Cuba format lain (CSV/PDF)
- Refresh halaman dan cuba lagi

### 12.6 Notifikasi Tidak Dihantar

**Masalah:** Staf tidak menerima notifikasi

**Penyelesaian:**
- Pastikan staf benarkan notifikasi browser
- Check tetapan notifikasi sistem
- Pastikan internet stabil
- Cuba hantar semula notifikasi

### 12.7 Sistem Lambat

**Masalah:** Admin panel berjalan perlahan

**Penyelesaian:**
- Check sambungan internet
- Clear cache browser
- Tutup tab lain yang tidak perlu
- Cuba browser lain

### 12.8 Data Tidak Sync

**Masalah:** Data tidak kemaskini secara masa nyata

**Penyelesaian:**
- Refresh halaman
- Check sambungan internet
- Tunggu beberapa saat untuk sync
- Log keluar dan log masuk semula

---

## 13. Keperluan Sistem Admin

### 13.1 Minimum Requirements

| Ciri | Keperluan Minimum |
|------|-------------------|
| Sistem Operasi | Windows 10+ / macOS 10.14+ / Linux |
| Browser | Chrome 90+, Edge 90+, Firefox 88+, Safari 14+ |
| Internet | WiFi atau Broadband |
| Resolusi | 1366x768 (disarankan 1920x1080) |
| RAM | 4GB (disarankan 8GB) |
| Penyimpanan | 100MB+ untuk cache |

### 13.2 Browser Disarankan

- **Chrome** - Paling disarankan, stabil
- **Edge** - Baik untuk Windows
- **Firefox** - Alternatif yang baik
- **Safari** - Untuk macOS

### 13.3 Internet Requirements

| Ciri | Keperluan |
|------|-----------|
| Kelajuan | Minimum 5 Mbps |
| Kestabilan | Sambungan stabil |
| Latensi | < 100ms (disarankan) |

---

## 14. Soalan Lazim (FAQ)

### Q1: Berapa banyak admin boleh ada dalam sistem?
**A:** Tidak had. Boleh tambah berapa banyak admin yang diperlukan.

### Q2: Boleh admin edit punch staf?
**A:** Tidak boleh edit punch, tetapi boleh tambah catatan atau luluskan permohonan pembetulan.

### Q3: Bagaimana jika staf tukar No KP?
**A:** Edit profil staf dan kemaskini No KP. Staf perlu log masuk semula.

### Q4: Boleh admin lihat lokasi GPS staf?
**A:** Ya, admin boleh lihat lokasi punch dalam detail kehadiran.

### Q5: Berapa lama data disimpan dalam sistem?
**A:** Data disimpan selama-lamanya kecuali dipadam secara manual.

### Q6: Boleh export data untuk tahun lepas?
**A:** Ya, boleh pilih mana-mana tarikh untuk export.

### Q7: Bagaimana jika admin lupa kata laluan?
**A:** Hubungi super admin untuk reset kata laluan.

### Q8: Boleh admin akses sistem dari telefon?
**A:** Ya, admin panel boleh diakses dari telefon tetapi tidak disarankan untuk penggunaan harian.

### Q9: Boleh set masa lewat berbeza untuk setiap staf?
**A:** Tidak boleh. Masa lewat adalah mengikut kategori (Guru/AKP).

### Q10: Bagaimana jika staf berpindah sekolah?
**A:** Deaktifkan akaun di sekolah lama. Staf perlu daftar akaun baru di sekolah baru.

### Q11: Boleh admin padam rekod kehadiran?
**A:** Tidak boleh padam rekod kehadiran untuk integriti data.

### Q12: Boleh admin lihat selfie staf?
**A:** Ya, admin boleh lihat selfie dalam detail kehadiran dan permohonan kecemasan.

### Q13: Bagaimana jika sistem down?
**A:** Hubungi admin teknikal untuk bantuan. Staf masih boleh guna aplikasi jika database masih aktif.

### Q14: Boleh admin tukar koordinat lokasi?
**A:** Ya, boleh tukar dalam tetapan lokasi.

### Q15: Bagaimana jika staf complain radius terlalu kecil?
**A:** Tambah radius dalam tetapan sistem.

---

## 15. Sokongan Teknikal

### 15.1 Hubungi Admin Teknikal

Jika menghadapi masalah teknikal:

1. Hubungi admin teknikal SATRIA
2. Berikan maklumat:
   - Masalah yang dihadapi
   - Screenshot error (jika ada)
   - Browser dan versi
   - Sistem operasi
   - Tarikh dan masa masalah

### 15.2 Maklumat Teknikal

Jika perlu report masalah kepada developer:

- **URL Admin Panel**: `https://satria-admin-panel-beryl.vercel.app`
- **URL Guru App**: `https://satria-v2.vercel.app`
- **Database**: Supabase
- **Framework**: Next.js (Admin Panel), Vanilla JS (Guru App)
- **Hosting**: Vercel

### 15.3 Error Messages Biasa

| Error Message | Maksud | Penyelesaian |
|---------------|--------|-------------|
| "Login gagal" | Email atau kata laluan salah | Check kelayakan, reset kata laluan |
| "Sambungan gagal" | Tidak ada internet | Check sambungan internet |
| "Data tidak dimuatkan" | Masalah load data | Refresh halaman, check internet |
| "Export gagal" | Masalah export file | Cuba format lain, refresh halaman |
| "Tetapan tidak disimpan" | Masalah simpan tetapan | Refresh halaman, cuba lagi |

---

## 16. Keselamatan & Privasi

### 16.1 Data Staf

- No KP disimpan dengan selamat dalam database
- Selfie disimpan dalam storage yang selamat
- Lokasi GPS hanya disimpan untuk rekod kehadiran
- Data tidak dikongsi dengan pihak ketiga

### 16.2 Akses Admin

- Setiap admin mempunyai kelayakan sendiri
- Aktiviti admin direkodkan dalam audit log
- Super admin boleh membatalkan akses admin
- Kata laluan perlu ditukar secara berkala

### 16.3 Backup Data

- Database backup automatik harian
- Backup disimpan selama 30 hari
- Admin boleh request backup manual jika perlu
- Data boleh dipulihkan jika ada masalah

### 16.4 Audit Trail

- Semua aktiviti direkodkan
- Log tidak boleh dipadam
- Log digunakan untuk keselamatan dan troubleshooting
- Log boleh dilihat oleh semua admin

---

## 17. Maintenance & Update

### 17.1 Update Sistem

- Sistem akan update secara automatik
- Notifikasi akan diberikan sebelum update
- Update mungkin mengambil masa beberapa minit
- Refresh halaman jika ada masalah selepas update

### 17.2 Maintenance

- Sistem mungkin down untuk maintenance
- Notifikasi akan diberikan jika ada maintenance
- Maintenance biasanya dilakukan pada waktu luar operasi
- Hubungi admin teknikal jika sistem down lama

### 17.3 Backup Berkala

- Database backup automatik harian
- Admin disarankan untuk export laporan berkala
- Simpan backup di lokasi selamat
- Uji restore backup secara berkala

---

## 18. Ringkasan Tugas Admin

### 18.1 Harian
1. Semak kehadiran hari ini
2. Luluskan permohonan (cuti/kecemasan)
3. Semak notifikasi baharu
4. Pantau staf yang belum punch

### 18.2 Mingguan
1. Export laporan kehadiran mingguan
2. Semak statistik kehadiran
3. Review audit log
4. Follow up permohonan tertunda

### 18.3 Bulanan
1. Export laporan kehadiran bulanan
2. Export laporan cuti
3. Export laporan lewat
4. Review statistik bulanan
5. Kongsi laporan dengan pengurusan

### 18.4 Tahunan
1. Export semua laporan tahunan
2. Archive data tahun lepas
3. Review tetapan sistem
4. Plan improvement untuk tahun depan

---

## 19. Best Practices

### 19.1 Urus Pengguna
- Tambah pengguna segera apabila staf baru mula kerja
- Deaktifkan pengguna segera apabila staf berhenti
- Pastikan maklumat pengguna sentiasa kemaskini
- Simpan rekod pengguna untuk rujukan

### 19.2 Kelulusan Permohonan
- Luluskan permohonan dalam masa 24 jam
- Berikan sebab yang jelas untuk penolakan
- Simpan rekod kelulusan untuk audit
- Follow up permohonan tertunda

### 19.3 Tetapan Sistem
- Review tetapan secara berkala
- Ubah tetapan mengikut keperluan sekolah
- Uji tetapan sebelum aktifkan
- Dokumentasikan sebarang perubahan

### 19.4 Keselamatan
- Tukar kata laluan setiap 3 bulan
- Jangan berkongsi kelayakan admin
- Log keluar selepas guna sistem
- Pantau audit log secara berkala

### 19.5 Komunikasi
- Hantar pengumuman untuk perubahan sistem
- Beritahu staf tentang maintenance
- Respons kepada pertanyaan staf dengan cepat
- Berikan latihan kepada staf baharu

---

## 20. Kontak & Bantuan

### 20.1 Admin Teknikal SATRIA
- Hubungi untuk masalah sistem teknikal
- Hubungi untuk masalah server/database
- Hubungi untuk request feature baru

### 20.2 Dokumentasi
- Manual Guru - PANDUAN-GURU.md
- Manual Admin - PANDUAN-ADMIN.md (dokumen ini)
- Release Notes - Dalam sistem

### 20.3 Training
- Request training untuk staf baharu
- Request refresher training untuk staf sedia ada
- Request training untuk admin baharu

---

## 21. Appendix

### 21.1 Istilah

| Istilah | Maksud |
|---------|--------|
| Punch | Rekod kehadiran masuk/keluar |
| GPS | Global Positioning System |
| Radius | Kawasan sekeliling lokasi |
| PWA | Progressive Web App |
| RLS | Row Level Security |
| Audit Log | Log aktiviti sistem |
| Super Admin | Admin dengan akses penuh |

### 21.2 Singkatan

| Singkatan | Maksud |
|----------|--------|
| AKP | Anggota Kumpulan Perkhidmatan |
| GPS | Global Positioning System |
| PWA | Progressive Web App |
| RLS | Row Level Security |
| UI | User Interface |
| UX | User Experience |

### 21.3 Hierarki Admin

| Level | Akses |
|-------|-------|
| Super Admin | Akses penuh termasuk urus admin |
| Admin Biasa | Akses pengurusan staf dan kehadiran |
| Admin Viewer | Hanya lihat data, tidak boleh edit |

---

**Versi Manual:** 1.0  
**Tarikh Kemaskini:** 25 Julai 2026  
**Versi Sistem:** SATRIA V.2.0

---

© 2026 SATRIA - Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran
