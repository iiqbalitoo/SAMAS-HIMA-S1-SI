# Panduan setup superadmin dan admin SAMAS

Panduan ini menjelaskan setup pertama kali dari awal sampai admin bisa masuk dan mengelola laporan. Ikuti urutannya. **Superadmin pertama hanya bisa dibuat satu kali** di database yang masih kosong; jangan mencoba membuatnya berulang kali.

## Ringkasnya: siapa melakukan apa?

- **Superadmin pertama** dibuat satu kali lewat `/setup`. Ia mengelola akun admin dan pengaturan sistem.
- **Admin** dibuat oleh superadmin lewat `/admin/settings`. Admin menerima email untuk membuat kata sandi, lalu mengaktifkan MFA. Admin dapat mengelola laporan, tetapi tidak dapat mengelola akun admin.
- **Semua akun pengelola** wajib mengaktifkan MFA (kode autentikator dua faktor) sebelum dashboard dapat digunakan.

## Yang perlu disiapkan

Siapkan:

1. Akses ke project **Vercel** dan database **Neon** yang benar.
2. Domain HTTPS yang akan dipakai, misalnya `https://samas.my.id`.
3. Node.js versi 22.19 atau lebih baru jika menjalankan migrasi dari komputer sendiri.
4. Untuk mengundang admin melalui email: akun **Resend**, API key, dan alamat pengirim yang sudah diverifikasi.
5. Aplikasi autentikator TOTP di ponsel, seperti aplikasi authenticator yang mendukung kode 6 digit.

> Pastikan project Vercel aktif dan mempunyai deployment Production. Jika project sedang paused, halaman setup dan login tidak akan berfungsi. Mengaktifkannya kembali mungkin berdampak pada tagihan Vercel.

## Bagian A — Siapkan database dan deployment

### 1. Pastikan database Neon yang benar

Salin **pooled connection string PostgreSQL** dari project Neon yang akan dipakai aplikasi. Jangan tempel URL ini ke chat, issue publik, atau repository; URL tersebut berisi kredensial database.

Jalankan migrasi ke database tersebut satu kali dari terminal tepercaya. Di PowerShell Windows:

```powershell
$env:DATABASE_URL = "TEMPEL_POOLED_CONNECTION_STRING_DI_TERMINAL_INI"
npm ci
npm run db:migrate
Remove-Item Env:DATABASE_URL
```

Ganti teks contoh dengan connection string Neon yang sebenarnya. Perintah migrasi bekerja pada database yang ditunjuk `DATABASE_URL`; pastikan project dan database Neon-nya benar sebelum menjalankannya. Jangan menjalankan migrasi ke database produksi yang salah.

### 2. Buat dua nilai rahasia yang berbeda

Di terminal komputer tepercaya, jalankan perintah berikut **dua kali**:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

- Hasil pertama menjadi `BETTER_AUTH_SECRET`.
- Hasil kedua menjadi `ADMIN_SETUP_TOKEN`.

Simpan di password manager atau pengelola secret. Jangan gunakan nilai yang sama untuk keduanya, jangan kirim melalui chat, dan jangan commit ke Git.

### 3. Atur environment variables di Vercel

Buka **Vercel → project SAMAS → Settings → Environment Variables**. Tambahkan variabel berikut untuk **Production**:

| Nama | Isi | Wajib untuk |
| --- | --- | --- |
| `DATABASE_URL` | Pooled connection string Neon yang database-nya sudah dimigrasikan | Login, setup, dan seluruh aplikasi |
| `APP_BASE_URL` | URL domain publik persis, misalnya `https://samas.my.id` (tanpa garis miring di akhir) | Login dan pemeriksaan asal permintaan |
| `BETTER_AUTH_SECRET` | Secret acak pertama, minimal 32 karakter | Autentikasi |
| `ADMIN_SETUP_TOKEN` | Secret acak kedua, minimal 32 karakter | Membuat superadmin pertama |
| `RESEND_API_KEY` | API key Resend yang aktif | Undangan dan reset kata sandi admin melalui email |
| `RESEND_FROM` | Alamat pengirim yang sudah diverifikasi di Resend | Pengiriman email |
| `TURNSTILE_SITE_KEY` | Site key Cloudflare Turnstile | Form laporan publik |
| `TURNSTILE_SECRET_KEY` | Secret key Turnstile yang pasangannya | Verifikasi form laporan di server |

Pastikan hostname pada `APP_BASE_URL` sama dengan domain yang dibuka. Di pengaturan Turnstile, daftarkan hostname domain tersebut. Untuk Resend, verifikasi domain/alamat pengirim terlebih dahulu.

**Email Resend diperlukan sebelum membuat admin tambahan.** Turnstile bukan syarat untuk membuat superadmin atau login; Turnstile diperlukan agar form laporan publik dapat digunakan.

### 4. Deploy konfigurasi

Simpan environment variables lalu lakukan **redeploy Production** dari Vercel agar fungsi server memakai konfigurasi terbaru. Tunggu sampai deployment berstatus berhasil. Jika perubahan dilakukan pada domain, pastikan domain tersebut menunjuk ke deployment ini.

## Bagian B — Buat superadmin pertama

### 5. Buka halaman setup satu kali

1. Buka `https://samas.my.id/setup` (ganti domain jika menggunakan domain lain).
2. Masukkan nilai `ADMIN_SETUP_TOKEN` yang disimpan sebelumnya.
3. Isi nama, email yang benar-benar bisa diakses, kata sandi minimal **14 karakter**, dan konfirmasi kata sandi yang sama.
4. Tekan **Buat superadmin** dan tunggu sampai halaman menyatakan superadmin berhasil dibuat.

Halaman dapat menampilkan **“Setup tidak tersedia”** jika token tidak terpasang, bootstrap sudah pernah diklaim, atau setup sudah selesai.

### 6. Tutup token setup setelah berhasil

Segera setelah pesan berhasil muncul:

1. Buka lagi **Vercel → Settings → Environment Variables**.
2. Hapus `ADMIN_SETUP_TOKEN` dari environment **Production**.
3. Redeploy Production agar token tidak lagi tersedia pada deployment aktif.

Jangan menghapus `BETTER_AUTH_SECRET` atau `DATABASE_URL`. Jangan membagikan token setup. Token setup hanya untuk bootstrap pertama, bukan untuk login.

### 7. Login superadmin dan aktifkan MFA

1. Buka `https://samas.my.id/admin/login`.
2. Masuk menggunakan email dan kata sandi superadmin yang baru dibuat.
3. Jika diminta, buka `/admin/mfa` dan masukkan kembali kata sandi untuk memulai penyiapan.
4. Masukkan akun HIMA SI ke aplikasi autentikator menggunakan secret TOTP yang ditampilkan. Jangan kirim atau bagikan secret tersebut.
5. **Simpan kode pemulihan** yang ditampilkan di tempat aman. Kode hanya ditampilkan saat penyiapan MFA; setelah meninggalkan halaman, kode tidak ditampilkan kembali.
6. Masukkan kode autentikator 6 digit, lalu tekan **Verifikasi dan aktifkan MFA**.
7. Setelah berhasil, dashboard superadmin tersedia di `/admin`; pengelolaan akun tersedia di `/admin/settings`.

Jika **admin** kehilangan ponsel atau kode pemulihan, superadmin dapat memilih **Reset MFA** untuk akun admin itu di `/admin/settings`; admin harus menyiapkan MFA kembali saat login. Jika **superadmin** kehilangan akses MFA, fitur reset akun admin tidak dapat digunakan untuk akun superadmin. Jangan mengubah tabel database secara langsung; minta pengelola sistem menangani pemulihan dengan aman.

## Bagian C — Buat akun admin tambahan

Lakukan bagian ini saat sudah login sebagai superadmin dan MFA superadmin sudah aktif.

### 8. Buat undangan admin

1. Buka `https://samas.my.id/admin/settings`.
2. Di bagian **Akun pengelola**, masukkan nama dan email admin. Pastikan alamat emailnya benar dan dapat menerima email.
3. Tekan **Buat akun dan kirim tautan setup**.
4. Jika email tidak sampai, periksa folder spam dan status konfigurasi email di halaman tersebut. Jika akun sudah terbuat tetapi email gagal, tekan **Kirim ulang setup** pada akun admin itu setelah konfigurasi Resend dibenahi.

Gunakan **Nonaktifkan** untuk mencabut akses admin yang tidak lagi diperlukan. Menonaktifkan akun akan mencabut sesi aktifnya. Jangan bagikan akun bersama; setiap admin sebaiknya memakai alamat email dan akun masing-masing.

### 9. Admin menerima undangan dan mengatur akun

Kirim instruksi berikut kepada admin yang diundang:

1. Buka email setup dari SAMAS dan ikuti tautannya.
2. Atur kata sandi baru yang unik, minimal **14 karakter**, lalu simpan dengan aman.
3. Buka `https://samas.my.id/admin/login` dan masuk dengan alamat email serta kata sandi baru.
4. Ikuti halaman MFA: konfirmasi kata sandi, tambahkan akun ke aplikasi autentikator, simpan kode pemulihan, lalu verifikasi kode 6 digit.
5. Setelah MFA aktif, dashboard pengelolaan laporan tersedia di `/admin`.

Tautan setup/reset bersifat pribadi. Jangan teruskan ke orang lain. Jika tautan tidak berlaku lagi, minta superadmin menekan **Kirim ulang setup**.

## Pengembangan lokal (opsional)

Gunakan `.env.local` yang tidak dikomit. Isi konfigurasi development dengan database yang memang ingin dipakai. Untuk autentikasi lokal, gunakan hostname `localhost`, bukan `127.0.0.1`:

```env
DATABASE_URL=POOLED_CONNECTION_STRING_DATABASE_DEVELOPMENT
APP_BASE_URL=http://localhost:4321
BETTER_AUTH_SECRET=SECRET_LOKAL_ACAK_MINIMAL_32_KARAKTER
ADMIN_SETUP_TOKEN=TOKEN_LOKAL_ACAK_MINIMAL_32_KARAKTER
```

Jangan memakai database produksi untuk mencoba bootstrap. Jalankan:

```sh
npm run db:migrate
npm run dev
```

Buka `http://localhost:4321/setup`. Buat superadmin lokal hanya jika database development tersebut masih kosong dan bootstrap-nya masih terbuka. Jangan mengubah status bootstrap produksi hanya demi pengujian lokal.

## Pemecahan masalah

| Gejala | Yang perlu diperiksa |
| --- | --- |
| Situs `/admin/login` atau `/setup` menampilkan HTTP 500 | Pastikan deployment Vercel berhasil/aktif, environment variables Production lengkap, `APP_BASE_URL` menggunakan HTTPS dan domain yang benar, `BETTER_AUTH_SECRET` minimal 32 karakter, serta database sudah dimigrasikan. Periksa **Vercel → Logs/Runtime Logs** untuk error spesifik. |
| Runtime log berisi `Invalid admin roles: superadmin` | Deployment yang berjalan memakai konfigurasi Better Auth lama. Deploy ulang versi terbaru dari branch `main`; jangan mengubah role akun atau database secara manual. |
| “Setup tidak tersedia” | Pastikan `ADMIN_SETUP_TOKEN` terpasang di Production dan deployment sudah redeploy. Jika setup pernah berhasil atau bootstrap sudah diklaim, halaman memang tidak bisa dipakai lagi. |
| “Invalid setup token” | Pastikan token yang dimasukkan sama persis dengan nilai `ADMIN_SETUP_TOKEN` pada deployment Production yang sedang aktif; perhatikan spasi dan jangan gunakan token Preview. |
| Setup gagal dan menyebut lock tetap tertutup | Jangan kirim ulang form, ubah `bootstrap_state`, atau membuka bootstrap sendiri. Lock satu kali mungkin sudah diklaim. Periksa runtime logs dan minta pemelihara sistem menangani pemulihan dengan aman. |
| Email undangan tidak datang | Pastikan `RESEND_API_KEY` aktif, `RESEND_FROM` telah diverifikasi, cek spam dan status layanan email. Setelah dibetulkan dan redeploy, gunakan **Kirim ulang setup** di `/admin/settings`. |
| Admin belum bisa masuk dashboard | Pastikan admin memakai link setup terbaru, kata sandinya sudah ditetapkan, dan MFA sudah diaktifkan. Akun pengelola tanpa MFA akan diarahkan ke `/admin/mfa`. |
| Kode MFA ditolak | Pastikan aplikasi autentikator menampilkan kode terbaru 6 digit dan waktu ponsel disetel otomatis. Jangan kirim kode atau secret MFA melalui chat. |
| Form laporan publik masih terkunci | Form laporan publik membutuhkan `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, konfigurasi email Resend, dan setidaknya satu admin aktif dengan MFA. Setelah environment variables diubah, redeploy. |

## Hal yang jangan dilakukan

- Jangan mengirim secret, connection string, token setup, kata sandi, kode MFA, atau kode pemulihan melalui chat.
- Jangan menaruh secret di kode, screenshot, atau repository.
- Jangan membuat akun admin/superadmin langsung melalui SQL atau mengubah status bootstrap secara manual.
- Jangan menjalankan bootstrap ulang pada database yang sudah pernah dipakai.
- Jangan menonaktifkan MFA untuk mempermudah login.
- Perubahan environment variables Vercel baru dipakai deployment setelah redeploy.
