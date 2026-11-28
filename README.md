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
#    Database dari Tahap 1? cukup jalankan migrasinya:
#    psql -d sim_sekolah -f database/migrations/002_auth.sql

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
