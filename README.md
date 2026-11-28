# SIM Sekolah

Sistem Informasi Manajemen Sekolah — React (Vite) + Tailwind, Express (MVC), PostgreSQL,
Capacitor (Android), notifikasi WhatsApp via Whacenter, dan payment gateway.

Role: **Admin**, **Guru**, **Siswa**, **Orang Tua**.

## Isi repositori (Tahap 1)

| Path | Isi |
|------|-----|
| `database/schema.sql` | Skema PostgreSQL lengkap (users & profil role, kelas/jurusan, mapel, jadwal, presensi, nilai, tagihan, pembayaran, log notifikasi) |
| `database/seed.sql` | Data contoh untuk development (password semua akun: `password123`) |
| `docs/ARCHITECTURE.md` | Arsitektur, struktur folder backend & frontend, strategi state management |
| `backend/` | API Express — modul **Presensi Harian** + trigger WhatsApp |

## Menjalankan backend

```bash
# 1. Database
createdb sim_sekolah
psql -d sim_sekolah -f database/schema.sql
psql -d sim_sekolah -f database/seed.sql

# 2. API
cd backend
cp .env.example .env          # isi DATABASE_URL, JWT_SECRET, WHACENTER_*
npm install
npm run dev                   # http://localhost:4000

# 3. Token untuk testing (sebelum modul login dibuat)
npm run token:dev -- 2 guru "Budi Santoso"
```

`WHACENTER_ENABLED=false` (default) = mode dry-run: pesan WhatsApp hanya ditulis ke log.

## API Presensi Harian — `/api/v1/attendances`

| Method | Endpoint | Role | Keterangan |
|--------|----------|------|------------|
| `POST` | `/bulk` | admin, guru | Simpan/koreksi presensi satu jadwal (UPSERT). Status `alpa`/`bolos` → WA ke orang tua |
| `GET` | `/?schedule_id=&date=` | admin, guru | Lembar presensi satu jadwal (siswa yang belum diabsen tetap muncul) |
| `PATCH` | `/:id` | admin, guru | Koreksi satu presensi; jika berubah ke `alpa`/`bolos` → WA |
| `GET` | `/students/:studentId?from=&to=` | semua | Riwayat + rekap. Siswa: miliknya; orang tua: anaknya |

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
