# Struktur projek SATRIA

Folder utama ini ialah satu-satunya folder kerja aktif selepas penyatuan pada 17 September 2026.

- Aplikasi guru: akar projek (`js`, `pages`, `api`, `css`, `assets`).
- Aplikasi admin: `admin-panel/`.
- URL guru: https://satria-v2-one.vercel.app
- URL admin: https://satria-admin-panel-beryl.vercel.app
- `public/` dijana melalui `npm run build`; ubah fail sumber, bukan output ini.

Kod dipindahkan daripada salinan `satria-v2 2` tanpa mengubah logik aplikasinya. Pembetulan URL admin yang telah dipersetujui dikekalkan dalam `js/config.js` dan `js/auth.js`. Peraturan Git ignore dikekalkan dan ditambah untuk fail sementara.

Sejarah Git utama, `.env.local` utama dan `.vercel` utama dikekalkan. Environment dan pautan Vercel admin dipindahkan bersama folder admin. Fail SQL hanya disimpan; tiada migrasi atau operasi pangkalan data dijalankan. Tiada deploy atau push Git dibuat semasa penyatuan.

## Backup pemulihan

Lokasi: `/Users/azhanshahbinyahya/Documents/GitHub/satria-backup-20260917-200804`

- `root-before/`: kandungan folder utama sebelum penyatuan, termasuk output dan dependencies lama.
- `older-nested-project/`: salinan nested lama `satria-v2`.
- `latest-git-history/`: sejarah Git daripada `satria-v2 2`.
- `source-metadata/`: environment dan metadata Vercel daripada akar salinan tersebut.
- `previous-generated/` dan `generated-and-old-patch/`: output build lama dan patch yang tidak diperlukan untuk build aktif.
- `source-files-before-adjustment/`: konfigurasi sebelum pembetulan URL dan Git ignore.
- `moves.json` dan `inventory-before.json`: rekod pemindahan dan hash fail untuk pemulihan.

Semua perubahan masih lokal dan belum di-commit. Perbezaan Git yang banyak berlaku kerana kod salinan lebih baharu dipindahkan ke repository utama yang lebih lama. Semak perubahan sebelum commit atau deploy.

## Jalankan lokal

Gunakan Node.js 22 atau lebih baharu. Dari folder projek utama, jalankan dua terminal:

```sh
# Terminal 1: guru dan API
npm run dev

# Terminal 2: admin
npm run dev:admin
```

- Guru: http://localhost:3001
- Admin: http://localhost:3000
- Hentikan setiap server dengan Ctrl+C.
- Runner lokal guru menggunakan `.env.local` utama. Runner admin menggunakan environment admin sedia ada dan mengarahkan API kepada localhost:3001.
- URL admin dalam respons konfigurasi guru lokal diubah kepada localhost:3000 untuk sesi lokal sahaja. URL production dalam fail sumber kekal.
- Pangkalan data Supabase masih pangkalan data sedia ada; tindakan simpan, punch atau pengubahsuaian melalui UI lokal boleh mengubah data sebenar.
- Memulakan server tidak melakukan deploy, migrasi, atau memulakan scheduler reminder.

### Supabase lokal

Projek lokal kini `nwteasmqpclaequuzdbl`. Tetapkan `SUPABASE_URL`, `SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` dalam `.env.local` utama. Kedua-dua runner menggunakan URL dan kunci anon tersebut; service role digunakan oleh API guru sahaja dan tidak dihantar ke browser. Restart kedua-dua server selepas mengubah environment. Konfigurasi production dalam fail sumber tidak diubah oleh override lokal ini.
