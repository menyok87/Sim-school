# SIM Sekolah

Sistem Informasi Manajemen Sekolah — React (Vite) + Tailwind, Express (MVC), PostgreSQL,
Capacitor (Android), notifikasi WhatsApp via Whacenter, dan payment gateway.

Role: **Admin**, **Guru**, **Siswa**, **Orang Tua**.

## Isi repositori

| Path | Isi |
|------|-----|
| `database/schema.sql` | Skema PostgreSQL lengkap (users & profil role, kelas/jurusan, mapel, jadwal, presensi, nilai, tagihan, pembayaran, log notifikasi) |
| `database/seed.sql` | Data contoh untuk development (password semua akun: `password123`) |
| `docs/ARCHITECTURE.md` | Arsitektur, struktur folder backend & frontend, strategi state management |
| `database/migrations/` | Migrasi untuk database yang sudah ada (mis. `002_auth.sql` dari Tahap 1 → 2) |
| `backend/` | API Express — modul **Auth** dan **Presensi Harian** (+ trigger WhatsApp) |
| `frontend/` | React + Vite + Tailwind v4 + Capacitor — login, beranda per role, presensi, profil & keamanan akun |

## Menjalankan backend

```bash
# 1. Database (instalasi baru)
createdb sim_sekolah
psql -d sim_sekolah -f database/schema.sql
psql -d sim_sekolah -f database/seed.sql
#    Database lama? jalankan migrasi yang belum pernah dijalankan, berurutan:
#    psql -d sim_sekolah -f database/migrations/002_auth.sql
#    psql -d sim_sekolah -f database/migrations/003_checkin.sql
#    psql -d sim_sekolah -f database/migrations/004_payments.sql
#    psql -d sim_sekolah -f database/migrations/005_assessments.sql
#    lalu isi titik lokasi sekolah (lihat "Presensi mandiri" di bawah)

# 2. API
cd backend
cp .env.example .env          # isi DATABASE_URL, JWT_SECRET, WHACENTER_*
npm install
npm run dev                   # http://localhost:4000

# 3. Frontend (terminal lain)
cd frontend
npm install
npm run dev                   # http://localhost:5173  (request /api diteruskan ke :4000)
```

Akun contoh (password `password123`): `admin`, `budi` / `sari` (guru), `andi` / `bunga` / `citra` (siswa),
`dedi` / `eko` / `fitri` (orang tua).

### Build APK Android (Capacitor)

```bash
cd frontend
echo "VITE_API_URL=https://api.sekolahanda.sch.id/api/v1" > .env.production   # URL server asli
npx cap add android           # sekali saja, butuh Android Studio / SDK
npm run cap:sync              # build web + salin ke proyek android
npm run cap:open              # buka di Android Studio → Build APK
```

Pastikan `https://localhost` ada di `CORS_ORIGINS` backend (origin WebView Capacitor).

Setelah `npx cap add android`, tambahkan izin berikut di `android/app/src/main/AndroidManifest.xml`
(di dalam `<manifest>`), dibutuhkan fitur scan presensi:

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-feature android:name="android.hardware.location.gps" android:required="false" />
```

## Presensi mandiri siswa (scan QR + GPS)

1. **Guru** membuka lembar presensi hari ini → tombol **QR** → QR tampil di HP/laptop/proyektor.
   Sesi bisa dibuka mulai 15 menit sebelum jam pelajaran dan otomatis tertutup di jam selesai.
2. **Siswa** membuka tab **Scan** → kamera & GPS menyala bersamaan → QR terbaca → presensi terkirim.
3. Server mencatat **Hadir** (≤ 10 menit setelah jam mulai) atau **Terlambat**, memakai jam server.
4. Guru menutup sesi → **"Belum scan → Alpa"** → Simpan (WA otomatis ke orang tua siswa yang Alpa).

Lapisan keamanan:
- QR berisi token HMAC yang **berganti tiap 30 detik** (token periode sebelumnya masih diterima),
  sehingga foto QR yang dikirim ke grup cepat kedaluwarsa. Token tidak disimpan di database.
- Siswa harus anggota kelas jadwal tsb; scan tidak pernah menimpa presensi yang sudah diisi guru.
- Lokasi harus dalam radius titik sekolah (`geofences`) dan akurasi GPS ≤ 150 m.
  Koordinat, akurasi & jarak disimpan di `attendances` untuk audit.
- Keterbatasan: lokasi berasal dari perangkat, jadi aplikasi "fake GPS" tetap mungkin. QR berputar
  yang hanya tampil di kelas adalah lapisan utamanya.

Atur titik sekolah (bisa lebih dari satu kampus):

```sql
INSERT INTO geofences (name, latitude, longitude, radius_m)
VALUES ('Kampus Utama', -6.175392, 106.827153, 150);   -- ambil koordinat dari Google Maps
```

| Method | Endpoint | Role | Keterangan |
|--------|----------|------|------------|
| `POST` | `/api/v1/attendance-sessions` | admin, guru | `{ schedule_id }` → buka/buka kembali sesi QR hari ini |
| `GET` | `/api/v1/attendance-sessions/:id/qr` | admin, guru | Token QR terkini, `rotates_in`, jumlah yang sudah scan |
| `POST` | `/api/v1/attendance-sessions/:id/close` | admin, guru | Tutup sesi lebih awal |
| `POST` | `/api/v1/attendances/check-in` | siswa | `{ qr_token, latitude, longitude, accuracy }` |

Kode error check-in: `QR_INVALID`, `QR_EXPIRED`, `SESSION_CLOSED` (410), `WRONG_CLASS`, `OUTSIDE_SCHOOL`,
`LOCATION_INACCURATE`, `GEOFENCE_NOT_SET`, `ALREADY_RECORDED` (409). Pengaturan ada di `.env`
(`QR_ROTATE_SECONDS`, `CHECKIN_OPEN_BEFORE_MINUTES`, `CHECKIN_LATE_MINUTES`, `CHECKIN_MAX_ACCURACY_M`).

## Input nilai

- **Guru** (`/nilai`): kelas + mapel yang diampu (diturunkan dari jadwal tahun ajaran aktif) →
  **Penilaian baru** (jenis, judul, tanggal, bobot) → lembar input nilai seluruh siswa.
  Ketik nilai lalu Enter untuk pindah ke siswa berikutnya; koma/titik desimal diterima; nilai di bawah KKM
  berwarna merah; statistik langsung terhitung; hanya nilai yang berubah yang disimpan.
- **Rekap** per kelas+mapel: nilai akhir, predikat, ketuntasan, dan **unduh CSV** (siap dibuka di Excel
  versi Indonesia: pemisah `;`, desimal koma, UTF-8 BOM).
- **Siswa / orang tua** (`/nilai-saya`): nilai akhir & predikat per mapel, rincian setiap penilaian.

Aturan perhitungan (`backend/src/utils/grading.js`):

- **Nilai akhir** = Σ(nilai × bobot) / Σ(bobot) dari penilaian yang sudah dinilai.
  Bobot bawaan: Tugas/Kuis 1, UH/Praktik/Proyek 2, UTS 3, UAS 4 (bisa diubah per penilaian).
- **Predikat** berdasarkan KKM mapel: D < KKM (belum tuntas); rentang KKM–100 dibagi tiga untuk C, B, A.
  Contoh KKM 75: C 75–83,32 · B 83,33–91,66 · A ≥ 91,67.
- Kolom jenis/judul/bobot/tanggal di `grades` disalin dari `assessments` dan dijaga tetap sama oleh
  trigger database, sehingga mengubah bobot penilaian otomatis berlaku untuk semua nilainya.

| Method | Endpoint | Role | Keterangan |
|--------|----------|------|------------|
| `GET` | `/api/v1/grades/teaching` | admin, guru | Kelas + mapel yang diampu |
| `GET` | `/api/v1/assessments?class_id=&subject_id=` | admin, guru | Daftar penilaian + statistik |
| `POST` | `/api/v1/assessments` | admin, guru | `{ class_id, subject_id, type, title, assessed_at, weight? }` |
| `GET` / `PATCH` / `DELETE` | `/api/v1/assessments/:id` | admin, guru | Lembar nilai / ubah / hapus (nilai ikut terhapus) |
| `PUT` | `/api/v1/assessments/:id/scores` | admin, guru | `{ scores: [{ student_id, score \| null, note? }] }` — `null` mengosongkan |
| `GET` | `/api/v1/grades/recap?class_id=&subject_id=&format=json\|csv` | admin, guru | Rekap kelas |
| `GET` | `/api/v1/grades/students/:studentId` | semua | Rapor nilai. Siswa: miliknya; orang tua: anaknya |

## Pembayaran SPP via QRIS

Alur: **Tagihan** → *Bayar dengan QRIS* → QR nominal pas (berlaku 15 menit) → bayar dari e-wallet /
m-banking apa pun → webhook gateway → tagihan **Lunas** → WhatsApp bukti bayar ke orang tua.
Aplikasi mem-polling status tiap 4 detik, jadi layar siswa & orang tua berubah otomatis.

- **Gateway**: Midtrans Core API (QRIS) lewat adapter (`backend/src/services/payment/providers/`).
  Gateway lain (Xendit, Tripay, ...) cukup ditambah sebagai adapter baru.
- **Mode `mock`** (default development): tanpa akun gateway; tombol *Simulasikan bayar* muncul di layar QR.
  Ditolak otomatis bila `NODE_ENV=production`.
- **Keamanan & konsistensi**
  - Webhook diverifikasi signature-nya (SHA-512), lalu status **dicek ulang ke API gateway**; isi webhook
    tidak pernah dipercaya mentah-mentah. Semua webhook dicatat di `payment_notifications`.
  - Idempoten: webhook berulang tidak menambah pembayaran; status sukses tidak pernah diturunkan.
  - Nominal dari gateway harus sama dengan nominal QR; jika tidak, tagihan **tidak** ditandai lunas.
  - Maksimal satu QR aktif per tagihan (dijamin unique index): siswa & orang tua yang menekan
    *Bayar* bersamaan mendapat QR yang sama.
  - Jika webhook tidak sampai (mis. server lokal), polling aplikasi menyinkronkan status langsung ke gateway.
- **Admin** (`/keuangan`): ringkasan tunggakan, filter & pencarian, dan *Buat SPP* untuk membuat tagihan
  satu periode bagi semua siswa aktif (aman dijalankan ulang).

Mengaktifkan Midtrans:

```bash
# backend/.env
PAYMENT_PROVIDER=midtrans
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxx     # sandbox dulu; jangan commit nilai asli
MIDTRANS_IS_PRODUCTION=false
```

Lalu di Dashboard Midtrans → Settings → Payment → *Notification URL*:
`https://<domain-api>/api/v1/payments/webhook/midtrans`, dan pastikan metode QRIS aktif di akun Anda.

| Method | Endpoint | Role | Keterangan |
|--------|----------|------|------------|
| `GET` | `/api/v1/invoices?status=&year=&month=&student_id=&search=` | admin, siswa, orang tua | Daftar + ringkasan. Siswa: miliknya; orang tua: anaknya |
| `GET` | `/api/v1/invoices/:id` | admin, siswa, orang tua | Detail + riwayat pembayaran |
| `POST` | `/api/v1/invoices/:id/pay-qris` | siswa, orang tua | Buat QR (atau kembalikan QR yang masih aktif) |
| `POST` | `/api/v1/invoices/generate-spp` | admin | `{ period_year, period_month, amount, due_date, class_id? }` |
| `GET` | `/api/v1/payments/:id` | admin, siswa, orang tua | Status pembayaran (di-polling) |
| `POST` | `/api/v1/payments/webhook/midtrans` | publik | Webhook Midtrans (signature) |
| `POST` | `/api/v1/payments/mock/:orderId/pay` | dev | Simulasi bayar (hanya `PAYMENT_PROVIDER=mock`) |

## API Auth — `/api/v1/auth`

| Method | Endpoint | Login? | Keterangan |
|--------|----------|--------|------------|
| `POST` | `/login` | – | `{ identifier, password, device_name? }` — identifier = username **atau** email |
| `POST` | `/refresh` | – | `{ refresh_token }` → pasangan token baru (refresh token dirotasi) |
| `POST` | `/logout` | – | `{ refresh_token }` — logout perangkat ini |
| `GET` | `/me` | ✔ | Data user + profil role (NIS & kelas siswa, NIP & kelas perwalian guru, daftar anak orang tua) |
| `PATCH` | `/password` | ✔ | `{ current_password, new_password }` — sesi lain dicabut, perangkat ini dapat token baru |
| `GET` | `/sessions` | ✔ | Daftar perangkat yang sedang login |
| `DELETE` | `/sessions/:sessionId` | ✔ | Akhiri sesi di perangkat lain |
| `POST` | `/logout-all` | ✔ | Logout dari semua perangkat |

Response login/refresh:

```json
{ "token_type": "Bearer", "access_token": "…", "expires_in": 900,
  "refresh_token": "…", "refresh_expires_in": 2592000, "session_id": "uuid", "user": { … } }
```

Error membawa `code` untuk ditangani frontend: `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED` (423),
`ACCOUNT_DISABLED` (403), `TOKEN_EXPIRED`, `SESSION_INVALID`, `RATE_LIMITED` (429).

### Desain keamanan
- **Access token** JWT HS256, 15 menit, hanya di memori client. **Refresh token** acak 384-bit, 30 hari,
  disimpan di database dalam bentuk hash SHA-256.
- **Rotasi + deteksi pencurian**: setiap refresh menerbitkan token baru. Jika token lama yang sudah
  dirotasi dipakai lagi, seluruh sesi turunannya dicabut.
- **Brute force**: rate limit 10×/15 menit per IP+akun, lalu akun dikunci 15 menit setelah 5× salah password.
  Username tak dikenal tetap menjalankan bcrypt agar waktu respons tidak membocorkan akun mana yang ada.
- Ganti password / logout-all / akun dinonaktifkan → sesi berakhir paling lambat 15 menit (umur access token).
- Frontend: refresh **single-flight** (banyak request 401 → satu refresh) dan dikunci antar-tab
  dengan Web Locks API, supaya dua tab tidak memakai refresh token yang sama.

> Untuk testing cepat tanpa login: `npm run token:dev -- 2 guru "Budi Santoso"`.

`WHACENTER_ENABLED=false` (default) = mode dry-run: pesan WhatsApp hanya ditulis ke log.

## API Presensi Harian — `/api/v1/attendances`

| Method | Endpoint | Role | Keterangan |
|--------|----------|------|------------|
| `POST` | `/bulk` | admin, guru | Simpan/koreksi presensi satu jadwal (UPSERT). Status `alpa`/`bolos` → WA ke orang tua |
| `GET` | `/?schedule_id=&date=` | admin, guru | Lembar presensi satu jadwal (siswa yang belum diabsen tetap muncul) |
| `PATCH` | `/:id` | admin, guru | Koreksi satu presensi; jika berubah ke `alpa`/`bolos` → WA |
| `GET` | `/students/:studentId?from=&to=` | semua | Riwayat + rekap. Siswa: miliknya; orang tua: anaknya |

Pendukung: `GET /api/v1/schedules?date=` (admin, guru) — jadwal pada tanggal tsb (guru: hanya yang ia ampu)
beserta progres presensi (`recorded` / `total_students`).

### Fitur presensi di aplikasi
- **Guru/Admin** (`/presensi`): pilih tanggal → daftar jadwal + progres → lembar presensi.
  Siswa yang belum diabsen otomatis "Hadir"; guru cukup mengubah yang tidak hadir. Hanya baris yang
  berubah yang dikirim. Peringatan sebelum meninggalkan halaman dengan perubahan belum disimpan.
- **Siswa / Orang tua** (`/riwayat-presensi`): rekap bulanan, tingkat kehadiran, riwayat per tanggal;
  orang tua dengan beberapa anak memilih anak lewat chip.

Contoh request:

```http
POST /api/v1/attendances/bulk
Authorization: Bearer <token>
Content-Type: application/json

{
  "schedule_id": 3,
  "date": "2026-11-28",
  "records": [
    { "student_id": 1, "status": "hadir" },
    { "student_id": 2, "status": "bolos", "note": "Tidak kembali setelah istirahat" },
    { "student_id": 3, "status": "alpa" }
  ]
}
```

### Aturan bisnis yang ditegakkan
- Guru hanya bisa mengisi presensi jadwal yang ia ampu (admin: semua).
- Tanggal harus sesuai hari jadwal dan tidak boleh di masa depan (zona WIB).
- Semua siswa harus anggota kelas pada jadwal tersebut.
- Notifikasi WA dikirim **setelah COMMIT**, di background (response guru tidak tertahan).
- **Anti pesan ganda**: presensi diklaim atomik (`parent_notified_at`); submit ulang tidak mengirim ulang.
  Jika status diubah, klaim di-reset sehingga orang tua diberi kabar status terbaru.
- Jika semua pengiriman gagal (atau siswa tanpa kontak orang tua), klaim dilepas agar bisa dikirim ulang.
- Whacenter: timeout, retry exponential backoff untuk 429/5xx/network, setiap percobaan tercatat di `notification_logs`.
