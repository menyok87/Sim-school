-- =============================================================================
--  Migrasi 003 — Presensi mandiri siswa (scan QR + lokasi GPS)
--  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/003_checkin.sql
--  (Instalasi baru cukup menjalankan schema.sql, yang sudah memuat perubahan ini.)
-- =============================================================================
BEGIN;

CREATE TYPE attendance_method AS ENUM ('manual', 'qr');

-- Titik lokasi sekolah (geofence). Bisa lebih dari satu (mis. kampus 1 & kampus 2).
-- Siswa dianggap berada di sekolah jika jaraknya <= radius_m dari salah satu titik aktif.
CREATE TABLE geofences (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        VARCHAR(100)  NOT NULL,
  latitude    NUMERIC(9,6)  NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude   NUMERIC(9,6)  NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  radius_m    INTEGER       NOT NULL DEFAULT 150 CHECK (radius_m BETWEEN 20 AND 5000),
  is_active   BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE TRIGGER trg_geofences_updated_at BEFORE UPDATE ON geofences
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Sesi presensi QR yang dibuka guru untuk satu jadwal pada satu tanggal.
-- QR yang tampil di layar guru adalah token turunan (HMAC) dari sesi ini dan
-- berganti tiap 30 detik; isi tabel ini tidak pernah dikirim ke siswa.
CREATE TABLE attendance_sessions (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  schedule_id      BIGINT       NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  attendance_date  DATE         NOT NULL,
  opened_by        BIGINT       REFERENCES users(id) ON DELETE SET NULL,
  opened_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  closes_at        TIMESTAMPTZ  NOT NULL,          -- otomatis berakhir di jam selesai pelajaran
  closed_at        TIMESTAMPTZ,                    -- diisi jika guru menutup lebih awal
  CONSTRAINT uq_attendance_session UNIQUE (schedule_id, attendance_date)
);

-- Jejak presensi mandiri pada tabel attendances
ALTER TABLE attendances
  ADD COLUMN method               attendance_method NOT NULL DEFAULT 'manual',
  ADD COLUMN session_id           BIGINT REFERENCES attendance_sessions(id) ON DELETE SET NULL,
  ADD COLUMN checked_in_at        TIMESTAMPTZ,
  ADD COLUMN latitude             NUMERIC(9,6),
  ADD COLUMN longitude            NUMERIC(9,6),
  ADD COLUMN location_accuracy_m  NUMERIC(7,1),
  ADD COLUMN distance_m           NUMERIC(8,1);   -- jarak ke titik sekolah terdekat saat scan

COMMIT;
