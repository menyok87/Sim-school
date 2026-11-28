-- =============================================================================
--  Migrasi 002 — Modul Auth
--  Untuk database yang dibuat dari schema.sql Tahap 1.
--  (Instalasi baru cukup menjalankan schema.sql, yang sudah memuat perubahan ini.)
--
--  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/002_auth.sql
-- =============================================================================
BEGIN;

-- Proteksi brute-force: kunci akun sementara setelah N kali gagal login
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS failed_login_attempts SMALLINT    NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until          TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS password_changed_at   TIMESTAMPTZ;

-- Refresh token (sesi login per perangkat)
--  * Disimpan dalam bentuk HASH SHA-256, bukan token aslinya: jika database bocor,
--    token tidak bisa dipakai.
--  * family_id: semua token hasil rotasi dari satu login. Jika token lama yang sudah
--    dirotasi dipakai lagi (indikasi dicuri), seluruh family dicabut.
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    CHAR(64)     NOT NULL UNIQUE,
  family_id     UUID         NOT NULL,
  device_name   VARCHAR(100),
  ip_address    VARCHAR(45),
  user_agent    VARCHAR(255),
  expires_at    TIMESTAMPTZ  NOT NULL,
  revoked_at    TIMESTAMPTZ,
  replaced_by   BIGINT       REFERENCES refresh_tokens(id) ON DELETE SET NULL,
  last_used_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user   ON refresh_tokens (user_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens (family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expiry ON refresh_tokens (expires_at);

COMMIT;
