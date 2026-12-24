# SAMAS-HIMA-S1-SI

## Portal Pelaporan HIMA SI

Portal aspirasi dan pelaporan anonim untuk Himpunan Mahasiswa S1 Sistem Informasi. Dibangun dengan Astro SSR, Vercel, Neon PostgreSQL, dan Better Auth.

## Fitur

- Formulir laporan anonim dengan kategori, validasi input, Turnstile, dan pembatasan kiriman.
- Dashboard admin untuk meninjau dan memperbarui laporan; superadmin dapat menghapus laporan langsung tanpa mengetik konfirmasi ID.
- Akun admin dan superadmin dengan kata sandi kuat serta reset kata sandi melalui email.
- Notifikasi di dashboard dan email Resend dengan outbox untuk pengiriman yang gagal.
- Audit log aktivitas admin, login berhasil/gagal, dan pengaturan retensi; penghapusan laporan hanya dilakukan manual.

## Persiapan

- Node.js 22.19 atau lebih baru.
- Akun Vercel dan Neon.
- Site key dan secret key Turnstile.
- API key Resend dan alamat pengirim yang telah diverifikasi.

Pasang dependensi, salin `.env.example` sebagai `.env.local`, lalu isi konfigurasi lokal. Jangan commit `.env.local` atau secret produksi.

```sh
npm ci
npm run db:migrate
npm run dev
```

`npm run build`, `npm run check`, dan `npm test` tersedia untuk validasi sebelum deploy.

## Menyiapkan Neon PostgreSQL

1. Buat project Neon dan salin **pooled connection string** PostgreSQL.
2. Simpan connection string sebagai `DATABASE_URL` di `.env.local`. Gunakan URL dengan SSL, misalnya `...?sslmode=require`; jangan membagikan URL ini di chat atau commit ke Git.
3. Terapkan skema awal satu kali:

   ```sh
   npm run db:migrate
   ```

   Migrasi dibuat transaksional dan tercatat pada tabel `app_migrations`. Perintah ini tidak menghapus data.

## Deploy ke Vercel

1. Impor repository GitHub ke Vercel dan pilih framework **Astro**. Adapter Vercel sudah dikonfigurasi di `astro.config.mjs`; build command-nya `npm run build`. Biarkan Output Directory memakai default framework (jangan set `dist`); adapter SSR menyiapkan output Vercel sendiri.
2. Atur environment variables untuk Production. Tambahkan juga untuk Preview jika ingin menguji autentikasi di deployment preview:

   - `DATABASE_URL` — pooled Neon connection string.
   - `APP_BASE_URL` — URL HTTPS publik untuk environment tersebut.
   - `BETTER_AUTH_SECRET` — nilai acak minimal 32 karakter.
   - `ADMIN_SETUP_TOKEN` — token acak sekali pakai, minimal 32 karakter.
   - `RESEND_API_KEY`
   - `RESEND_FROM`
   - `TURNSTILE_SECRET_KEY`
   - `TURNSTILE_SITE_KEY`

   Buat secret acak secara lokal dengan:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

   Jalankan perintah itu dua kali untuk `BETTER_AUTH_SECRET` dan `ADMIN_SETUP_TOKEN`. Jangan gunakan nilai contoh dari `.env.example` di production. Daftarkan hostname deployment pada Turnstile dan verifikasi alamat `RESEND_FROM`.

3. Deploy dari Vercel. Setelah environment variables berubah, jalankan redeploy agar Function mengambil konfigurasi terbaru.
4. Buka `/setup` dan buat superadmin pertama. Setelah berhasil, hapus `ADMIN_SETUP_TOKEN` dari Vercel environment lalu redeploy. Login dengan email dan kata sandi superadmin.
5. Buat akun admin berikutnya melalui pengaturan superadmin.

Formulir publik baru aktif setelah Turnstile, Resend, dan setidaknya satu akun admin aktif sudah dikonfigurasi.

## Migrasi dan operasional

- Migrasi PostgreSQL aktif berada di `migrations/postgres/`. `npm run build` (termasuk build Vercel) menjalankan migrasi yang belum diterapkan sebelum `astro build`; `npm run db:migrate` tetap tersedia untuk menjalankannya secara terpisah dari lingkungan tepercaya.
- Skema D1 lama disimpan terpisah di `migrations/cloudflare/` hanya sebagai arsip untuk deployment lama; deployment Vercel tidak memakai Cloudflare D1.
- Laporan tidak meminta identitas pelapor. Aplikasi tidak menyimpan alamat IP mentah bersama laporan; hosting dan proteksi spam tetap dapat memproses metadata koneksi untuk keamanan dan pembatasan frekuensi.
- Retensi laporan dimulai dalam keadaan nonaktif. Superadmin dapat memilih batas 30, 90, atau 180 hari, lalu menjalankan penghapusan secara manual.
- Kode laporan baru berupa 8 karakter acak (huruf kapital dan angka tanpa karakter ambigu seperti `0`, `1`, `I`, dan `O`); kode laporan lama berformat UUID tetap dapat dilacak.
- Superadmin dapat mengedit topik, judul, dan isi laporan melalui halaman detail laporan; setiap perubahan tercatat sebagai audit `report.edited` tanpa menyimpan isi laporan di metadata audit.
- Penghapusan satu laporan hanya dapat dilakukan superadmin langsung dari halaman detail laporan. Catatan, notifikasi, dan item outbox terkait ikut dihapus; audit `report.deleted` yang tersisa hanya menyimpan status sebelumnya dan jumlah item outbox yang dibersihkan.
- Audit login admin mencatat keberhasilan dan kegagalan tanpa menyimpan alamat email, kata sandi, atau alamat IP dalam metadata audit.
- Email yang gagal dikirim dicatat di outbox dan dapat dicoba ulang oleh superadmin.
- Batasi akses ke akun Vercel dan Neon, simpan secret hanya di environment variables, dan tinjau audit log serta outbox secara berkala.
- Sistem keamanan tetap bergantung pada konfigurasi Vercel, Neon, Turnstile, Resend, dan pengelolaan akun yang benar; tidak ada jaminan keamanan yang sempurna.
