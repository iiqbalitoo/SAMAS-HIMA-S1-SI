# SAMAS-HIMA-S1-SI

## Portal Pelaporan HIMA SI

Portal aspirasi dan pelaporan anonim untuk Himpunan Mahasiswa S1 Sistem Informasi. Dibangun dengan Astro, Cloudflare Workers, D1, dan Better Auth.

## Fitur

- Formulir laporan anonim dengan kategori, validasi input, Turnstile, dan pembatasan kiriman.
- Dashboard admin untuk meninjau dan memperbarui status laporan.
- Akun admin dan superadmin, MFA TOTP wajib, kode pemulihan, dan reset kata sandi melalui email.
- Notifikasi di dashboard dan email Resend dengan outbox untuk pengiriman yang gagal.
- Audit log dan pengaturan retensi; penghapusan laporan hanya dilakukan manual.

## Persiapan

- Node.js 22.19 atau lebih baru.
- Akun Cloudflare dengan akses Workers dan D1.
- Site key dan secret key Turnstile.
- API key Resend dan alamat pengirim yang telah diverifikasi.

Pasang dependensi dan jalankan pemeriksaan lokal:

```sh
npm ci
npm run check
npm test
npm run build
```

Salin `.dev.vars.example` ke `.dev.vars` untuk pengembangan lokal, lalu isi nilai lokal yang sesuai. Jangan commit `.dev.vars` atau secret produksi.

## Menyiapkan D1 dan deploy

1. Autentikasi Cloudflare melalui CLI:

   ```sh
   npx cf auth login
   ```

2. Buat basis data D1 dengan nama binding yang dipakai aplikasi:

   ```sh
   npx cf d1 create --name hima-si-reporting
   ```

3. Ambil ID basis data dari hasil pembuatan atau `npx cf d1 list`. Tambahkan ID tersebut pada binding `DB` di `cloudflare.config.ts`, dengan tetap mempertahankan nama:

   ```ts
   DB: bindings.d1({ id: "ID_D1_ANDA", name: "hima-si-reporting" }),
   ```

4. Terapkan migrasi ke D1 produksi menggunakan ID tersebut:

   ```sh
   npx cf d1 migrations apply ID_D1_ANDA
   ```

5. Di pengaturan Worker Cloudflare, tambahkan secret berikut. Gunakan URL produksi HTTPS yang tepat untuk `APP_BASE_URL`; buat `BETTER_AUTH_SECRET` dan `ADMIN_SETUP_TOKEN` acak yang panjang dan unik.

   - `APP_BASE_URL`
   - `BETTER_AUTH_SECRET` (minimal 32 karakter)
   - `ADMIN_SETUP_TOKEN` (token sekali pakai yang panjang)
   - `RESEND_API_KEY`
   - `RESEND_FROM`
   - `TURNSTILE_SECRET_KEY`
   - `TURNSTILE_SITE_KEY`

   Site key Turnstile bukan rahasia, tetapi aplikasi membacanya sebagai konfigurasi Worker. Pastikan domain produksi terdaftar pada konfigurasi Turnstile dan alamat `RESEND_FROM` sudah diverifikasi.

6. Deploy Worker:

   ```sh
   npm run deploy
   ```

7. Buka `/setup` pada domain produksi, lalu buat superadmin pertama. Setelah berhasil, hapus `ADMIN_SETUP_TOKEN` dari secrets Worker. Login, aktifkan MFA TOTP, dan simpan kode pemulihan di tempat aman. Buat akun admin berikutnya melalui pengaturan superadmin.

Formulir publik baru aktif setelah Turnstile, Resend, dan setidaknya satu admin aktif dengan MFA sudah dikonfigurasi.

## Operasional dan privasi

- Laporan tidak meminta identitas pelapor. Cloudflare tetap memproses metadata koneksi untuk melayani permintaan; aplikasi hanya memakai alamat IP untuk pemeriksaan keamanan dan pembatasan frekuensi, bukan menyimpan identitas tersebut bersama laporan.
- Retensi laporan dimulai dalam keadaan nonaktif. Superadmin dapat memilih batas 30, 90, atau 180 hari, lalu menjalankan penghapusan secara manual.
- Email yang gagal dikirim dicatat di outbox dan dapat dicoba ulang oleh superadmin.
- Gunakan HTTPS, batasi akses ke akun Cloudflare, simpan secret hanya di pengelola secret, dan tinjau audit log serta outbox secara berkala.
- Sistem keamanan tetap bergantung pada konfigurasi Cloudflare, Turnstile, Resend, dan pengelolaan akun yang benar; tidak ada jaminan keamanan yang sempurna.
