# Panduan setup admin SAMAS

Panduan ini menjelaskan cara membuat superadmin pertama. Proses bootstrap hanya dapat berhasil **satu kali**, sebelum ada akun pengguna di database.

## 1. Siapkan database

Pastikan `DATABASE_URL` menunjuk ke database Neon yang benar. Dari lingkungan tepercaya, jalankan migrasi:

```sh
npm run db:migrate
```

Migrasi PostgreSQL dapat dijalankan ulang dan tidak menghapus data. Jangan arahkan migrasi production ke database lokal atau database yang salah.

## 2. Atur environment variables

### Wajib untuk aplikasi dan bootstrap

Atur variabel berikut di Vercel → **Project Settings → Environment Variables**:

| Variabel | Isi |
| --- | --- |
| `DATABASE_URL` | Pooled connection string Neon |
| `APP_BASE_URL` | URL publik yang persis, menggunakan HTTPS, misalnya `https://samas.my.id` |
| `BETTER_AUTH_SECRET` | Secret acak minimal 32 karakter |
| `ADMIN_SETUP_TOKEN` | Token acak sekali pakai, minimal 32 karakter |

Buat nilai acak **secara terpisah** untuk `BETTER_AUTH_SECRET` dan `ADMIN_SETUP_TOKEN`. Jalankan perintah ini dua kali, lalu simpan setiap hasil hanya di pengelola secret:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Jangan gunakan nilai contoh dalam `.env.example` untuk production dan jangan kirim secret melalui chat.

### Untuk undangan email dan formulir laporan

Variabel berikut diperlukan agar email dan pelaporan publik berfungsi:

| Variabel | Kegunaan |
| --- | --- |
| `RESEND_API_KEY` | Mengirim undangan admin, reset kata sandi, dan notifikasi |
| `RESEND_FROM` | Alamat pengirim yang telah diverifikasi di Resend |
| `TURNSTILE_SITE_KEY` | Widget verifikasi spam di formulir |
| `TURNSTILE_SECRET_KEY` | Validasi token Turnstile di server |

Tambahkan hostname deployment ke konfigurasi Turnstile. Atur variabel untuk environment Vercel yang digunakan (Production dan, bila diperlukan, Preview). Setelah mengubah variabel, redeploy agar server mengambil konfigurasi terbaru.

## 3. Buat superadmin pertama

1. Pastikan deployment Vercel aktif dan membuka URL publik HTTPS yang sama dengan `APP_BASE_URL`.
2. Buka `https://samas.my.id/setup` (ganti domain jika deployment memakai domain lain).
3. Isi `ADMIN_SETUP_TOKEN`, nama, email, dan kata sandi minimal 14 karakter.
4. Tekan **Buat superadmin**.
5. Setelah berhasil, hapus `ADMIN_SETUP_TOKEN` dari environment variables Vercel, lalu redeploy.

Bootstrap ditutup setelah berhasil; jangan mencoba membuat superadmin pertama berulang kali. Halaman setup juga menolak pembuatan jika sudah ada akun atau status bootstrap bukan `open`.

## 4. Login dan aktifkan MFA

1. Buka `/admin/login` pada domain aplikasi.
2. Login menggunakan email dan kata sandi superadmin.
3. Ikuti langkah untuk mengaktifkan MFA TOTP menggunakan aplikasi autentikator.
4. Simpan recovery codes di tempat aman. Jangan membagikannya.
5. Setelah MFA aktif, dashboard tersedia di `/admin`.

Superadmin dapat membuat akun admin berikutnya melalui `/admin/settings`. Akun yang diundang harus menyelesaikan setup dan mengaktifkan MFA.

## Pengembangan lokal

Gunakan `.env.local` yang tidak dikomit. Untuk akses lokal, isi:

```env
APP_BASE_URL=http://localhost:4321
```

Lalu buka `http://localhost:4321` atau `http://localhost:4321/setup`. Gunakan hostname `localhost`, bukan `127.0.0.1`; autentikasi hanya mengizinkan HTTP lokal pada hostname tersebut. Untuk deployment non-lokal, `APP_BASE_URL` wajib HTTPS.

## Jika setup tidak tersedia

- **“Setup tidak tersedia”**: `ADMIN_SETUP_TOKEN` belum dipasang, bootstrap bukan `open`, atau proses setup sebelumnya sudah diklaim.
- **Error `APP_BASE_URL must use HTTPS outside local development`**: pastikan URL production memakai HTTPS. Untuk development lokal, gunakan `http://localhost:4321`.
- **Setup gagal setelah pengiriman**: bootstrap dapat sudah terkunci. Jangan mengubah `bootstrap_state` secara manual atau mengaktifkan kembali token; periksa log deployment dan minta pemelihara sistem menangani pemulihan dengan aman.
- **Formulir publik masih terkunci**: selain konfigurasi Turnstile dan Resend, harus ada setidaknya satu admin aktif yang sudah mengaktifkan MFA.

Jika project Vercel sedang paused, deployment dan halaman `/setup` tidak akan tersedia sampai project aktif kembali. Periksa dampak billing sebelum mengaktifkannya.
