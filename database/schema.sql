-- =============================================================================
--  SIM SEKOLAH — Skema Database (PostgreSQL 14+)
-- =============================================================================
--  Konvensi:
--   * Primary key  : BIGINT GENERATED ALWAYS AS IDENTITY (aman & scalable).
--   * Waktu        : TIMESTAMPTZ (simpan UTC, konversi ke Asia/Jakarta di app).
--   * Soft delete  : kolom deleted_at pada tabel master (users, classes, dll).
--   * updated_at   : diperbarui otomatis oleh trigger set_updated_at().
--   * Nilai enum   : memakai tipe ENUM PostgreSQL agar data konsisten.
--
--  Urutan eksekusi: jalankan file ini sekali pada database kosong.
--    psql -U postgres -d sim_sekolah -f database/schema.sql
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. ENUM TYPES
-- -----------------------------------------------------------------------------
CREATE TYPE user_role          AS ENUM ('admin', 'guru', 'siswa', 'orang_tua');
CREATE TYPE gender_type        AS ENUM ('L', 'P');
CREATE TYPE semester_type      AS ENUM ('ganjil', 'genap');
CREATE TYPE attendance_status  AS ENUM ('hadir', 'sakit', 'izin', 'alpa', 'bolos', 'terlambat');
CREATE TYPE grade_type         AS ENUM ('tugas', 'kuis', 'uh', 'uts', 'uas', 'praktik', 'proyek');
CREATE TYPE invoice_status     AS ENUM ('unpaid', 'pending', 'paid', 'partial', 'expired', 'cancelled');
CREATE TYPE payment_status     AS ENUM ('pending', 'success', 'failed', 'expired', 'refunded');
CREATE TYPE notif_channel      AS ENUM ('whatsapp', 'email', 'push');
CREATE TYPE notif_status       AS ENUM ('queued', 'sent', 'failed');
CREATE TYPE attendance_method  AS ENUM ('manual', 'qr');

-- -----------------------------------------------------------------------------
-- Helper: trigger untuk otomatis mengisi updated_at
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. USERS — satu tabel akun untuk semua role (Admin, Guru, Siswa, Orang Tua)
--    Data spesifik per-role disimpan di tabel profil (teachers, students, parents)
--    agar tabel users tetap ramping & proses autentikasi seragam.
-- -----------------------------------------------------------------------------
CREATE TABLE users (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  role            user_role     NOT NULL,
  name            VARCHAR(150)  NOT NULL,
  username        VARCHAR(50)   NOT NULL,
  email           VARCHAR(150),
  phone           VARCHAR(20),                 -- format 62xxxxxxxx (dipakai untuk WhatsApp)
  password_hash   VARCHAR(255)  NOT NULL,      -- bcrypt/argon2, JANGAN simpan plain text
  avatar_url      VARCHAR(255),
  is_active       BOOLEAN       NOT NULL DEFAULT TRUE,
  last_login_at   TIMESTAMPTZ,
  -- Proteksi brute-force: akun dikunci sementara setelah N kali gagal login
  failed_login_attempts SMALLINT NOT NULL DEFAULT 0,
  locked_until          TIMESTAMPTZ,
  password_changed_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ
);
-- Unik hanya untuk baris yang belum di-soft-delete
CREATE UNIQUE INDEX uq_users_username ON users (LOWER(username)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_users_email    ON users (LOWER(email))    WHERE deleted_at IS NULL AND email IS NOT NULL;
CREATE INDEX idx_users_role ON users (role) WHERE deleted_at IS NULL;

-- Profil guru
CREATE TABLE teachers (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT       NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  nip         VARCHAR(30)  UNIQUE,
  gender      gender_type,
  address     TEXT,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Profil orang tua / wali
CREATE TABLE parents (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT       NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  occupation  VARCHAR(100),
  address     TEXT,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. TAHUN AJARAN, JURUSAN & KELAS
-- -----------------------------------------------------------------------------
CREATE TABLE academic_years (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        VARCHAR(20)    NOT NULL,          -- contoh: "2026/2027"
  semester    semester_type  NOT NULL,
  start_date  DATE           NOT NULL,
  end_date    DATE           NOT NULL,
  is_active   BOOLEAN        NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_academic_years UNIQUE (name, semester),
  CONSTRAINT ck_academic_years_range CHECK (end_date > start_date)
);
-- Hanya boleh ada SATU tahun ajaran aktif
CREATE UNIQUE INDEX uq_academic_years_active ON academic_years (is_active) WHERE is_active;

CREATE TABLE majors (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        VARCHAR(20)   NOT NULL UNIQUE,    -- contoh: "IPA", "IPS", "TKJ", "RPL"
  name        VARCHAR(100)  NOT NULL,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at  TIMESTAMPTZ
);

CREATE TABLE classes (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  academic_year_id     BIGINT       NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  major_id             BIGINT       REFERENCES majors(id) ON DELETE SET NULL,  -- NULL untuk SD/SMP
  homeroom_teacher_id  BIGINT       REFERENCES teachers(id) ON DELETE SET NULL, -- wali kelas
  grade_level          SMALLINT     NOT NULL CHECK (grade_level BETWEEN 1 AND 13),
  name                 VARCHAR(50)  NOT NULL,   -- contoh: "XI IPA 2"
  capacity             SMALLINT     NOT NULL DEFAULT 36 CHECK (capacity > 0),
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  deleted_at           TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_classes_name_year ON classes (academic_year_id, name) WHERE deleted_at IS NULL;

-- Profil siswa (didefinisikan setelah classes karena merujuk kelas aktif)
CREATE TABLE students (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      BIGINT       NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  class_id     BIGINT       REFERENCES classes(id) ON DELETE SET NULL,  -- kelas saat ini
  nis          VARCHAR(20)  NOT NULL UNIQUE,
  nisn         VARCHAR(20)  UNIQUE,
  gender       gender_type,
  birth_place  VARCHAR(100),
  birth_date   DATE,
  address      TEXT,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_students_class ON students (class_id);

-- Relasi siswa <-> orang tua (many-to-many: 1 siswa bisa punya ayah & ibu,
-- 1 orang tua bisa punya beberapa anak di sekolah yang sama)
CREATE TABLE student_parents (
  student_id    BIGINT       NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  parent_id     BIGINT       NOT NULL REFERENCES parents(id)  ON DELETE CASCADE,
  relationship  VARCHAR(20)  NOT NULL DEFAULT 'wali',  -- ayah / ibu / wali
  is_primary    BOOLEAN      NOT NULL DEFAULT TRUE,    -- kontak utama penerima notifikasi
  PRIMARY KEY (student_id, parent_id)
);
CREATE INDEX idx_student_parents_parent ON student_parents (parent_id);

-- -----------------------------------------------------------------------------
-- 3. MATA PELAJARAN
-- -----------------------------------------------------------------------------
CREATE TABLE subjects (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  major_id     BIGINT        REFERENCES majors(id) ON DELETE SET NULL, -- NULL = mapel umum
  code         VARCHAR(20)   NOT NULL UNIQUE,   -- contoh: "MTK-W", "FIS"
  name         VARCHAR(100)  NOT NULL,
  kkm          NUMERIC(5,2)  NOT NULL DEFAULT 75 CHECK (kkm BETWEEN 0 AND 100), -- KKM/KKTP
  description  TEXT,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deleted_at   TIMESTAMPTZ
);

-- -----------------------------------------------------------------------------
-- 4. JADWAL PELAJARAN
--    day_of_week mengikuti ISO-8601: 1 = Senin ... 7 = Minggu
-- -----------------------------------------------------------------------------
CREATE TABLE schedules (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  academic_year_id  BIGINT       NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  class_id          BIGINT       NOT NULL REFERENCES classes(id)  ON DELETE CASCADE,
  subject_id        BIGINT       NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  teacher_id        BIGINT       NOT NULL REFERENCES teachers(id) ON DELETE RESTRICT,
  day_of_week       SMALLINT     NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  start_time        TIME         NOT NULL,
  end_time          TIME         NOT NULL,
  room              VARCHAR(50),
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_schedules_time CHECK (end_time > start_time)
);
CREATE INDEX idx_schedules_class_day   ON schedules (class_id, day_of_week);
CREATE INDEX idx_schedules_teacher_day ON schedules (teacher_id, day_of_week);

-- Cegah jadwal bentrok: kelas yang sama / guru yang sama tidak boleh punya
-- dua jadwal yang waktunya beririsan di hari yang sama.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE schedules ADD CONSTRAINT ex_schedules_class_overlap
  EXCLUDE USING gist (
    class_id WITH =, day_of_week WITH =, academic_year_id WITH =,
    tsrange('2000-01-01'::date + start_time, '2000-01-01'::date + end_time) WITH &&
  );
ALTER TABLE schedules ADD CONSTRAINT ex_schedules_teacher_overlap
  EXCLUDE USING gist (
    teacher_id WITH =, day_of_week WITH =, academic_year_id WITH =,
    tsrange('2000-01-01'::date + start_time, '2000-01-01'::date + end_time) WITH &&
  );

-- -----------------------------------------------------------------------------
-- 4b. LOKASI SEKOLAH & SESI PRESENSI QR (lihat juga migrations/003_checkin.sql)
--     geofences: titik sekolah; siswa dianggap di sekolah jika jarak <= radius_m.
--     attendance_sessions: sesi QR yang dibuka guru. QR di layar guru adalah
--     token HMAC turunan sesi ini yang berganti tiap 30 detik.
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 5. PRESENSI — per siswa, per jadwal (jam pelajaran), per tanggal
--    Status 'bolos' dibedakan dari 'alpa': siswa tercatat hadir di sekolah
--    (mis. presensi jam pertama) tetapi tidak masuk di jam pelajaran ini.
-- -----------------------------------------------------------------------------
CREATE TABLE attendances (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  schedule_id        BIGINT             NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  student_id         BIGINT             NOT NULL REFERENCES students(id)  ON DELETE CASCADE,
  attendance_date    DATE               NOT NULL,
  status             attendance_status  NOT NULL,
  note               VARCHAR(255),
  recorded_by        BIGINT             REFERENCES users(id) ON DELETE SET NULL,
  parent_notified_at TIMESTAMPTZ,       -- diisi saat WA ke orang tua berhasil terkirim
  -- Presensi mandiri (scan QR + GPS)
  method              attendance_method NOT NULL DEFAULT 'manual',
  session_id          BIGINT            REFERENCES attendance_sessions(id) ON DELETE SET NULL,
  checked_in_at       TIMESTAMPTZ,
  latitude            NUMERIC(9,6),
  longitude           NUMERIC(9,6),
  location_accuracy_m NUMERIC(7,1),
  distance_m          NUMERIC(8,1),     -- jarak ke titik sekolah terdekat saat scan
  created_at         TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
  -- 1 siswa hanya punya 1 catatan presensi untuk 1 jadwal di 1 tanggal (kunci UPSERT)
  CONSTRAINT uq_attendance UNIQUE (schedule_id, student_id, attendance_date)
);
CREATE INDEX idx_attendances_student_date ON attendances (student_id, attendance_date);
CREATE INDEX idx_attendances_date_status  ON attendances (attendance_date, status);

-- -----------------------------------------------------------------------------
-- 6. NILAI
--    assessments: satu kegiatan penilaian untuk satu kelas & mapel
--                 (mis. "UH Bab 3 - Vektor"); nilai tiap siswa ada di grades.
--    (lihat juga migrations/005_assessments.sql)
-- -----------------------------------------------------------------------------
CREATE TABLE assessments (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  academic_year_id  BIGINT        NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  class_id          BIGINT        NOT NULL REFERENCES classes(id)        ON DELETE CASCADE,
  subject_id        BIGINT        NOT NULL REFERENCES subjects(id)       ON DELETE RESTRICT,
  teacher_id        BIGINT        REFERENCES teachers(id)                ON DELETE SET NULL,
  created_by        BIGINT        REFERENCES users(id)                   ON DELETE SET NULL,
  type              grade_type    NOT NULL,
  title             VARCHAR(100)  NOT NULL,
  description       TEXT,
  assessed_at       DATE          NOT NULL,
  weight            NUMERIC(5,2)  NOT NULL DEFAULT 1 CHECK (weight > 0 AND weight <= 100),
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_assessments_class_subject ON assessments (class_id, subject_id, academic_year_id, assessed_at);

CREATE TABLE grades (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id        BIGINT        NOT NULL REFERENCES students(id)       ON DELETE CASCADE,
  subject_id        BIGINT        NOT NULL REFERENCES subjects(id)       ON DELETE RESTRICT,
  teacher_id        BIGINT        REFERENCES teachers(id)                ON DELETE SET NULL,
  academic_year_id  BIGINT        NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  type              grade_type    NOT NULL,
  title             VARCHAR(100),                 -- contoh: "Tugas Bab 3 - Vektor"
  score             NUMERIC(5,2)  NOT NULL CHECK (score BETWEEN 0 AND 100),
  weight            NUMERIC(5,2)  NOT NULL DEFAULT 1 CHECK (weight > 0), -- bobot untuk rata-rata
  note              TEXT,
  assessed_at       DATE          NOT NULL DEFAULT CURRENT_DATE,
  assessment_id     BIGINT        REFERENCES assessments(id)             ON DELETE CASCADE,
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_grades_student_year ON grades (student_id, academic_year_id, subject_id);
CREATE INDEX idx_grades_subject_year ON grades (subject_id, academic_year_id);
-- Satu siswa hanya punya satu nilai per penilaian (kunci UPSERT)
CREATE UNIQUE INDEX uq_grades_assessment_student ON grades (assessment_id, student_id) WHERE assessment_id IS NOT NULL;

-- Kolom mapel/jenis/judul/bobot/tanggal di grades disalin dari penilaiannya
-- (memudahkan query rapor). Trigger menjaga salinan itu SELALU sama.
CREATE OR REPLACE FUNCTION grades_fill_from_assessment() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.assessment_id IS NOT NULL THEN
    SELECT a.subject_id, a.teacher_id, a.academic_year_id, a.type, a.title, a.weight, a.assessed_at
      INTO NEW.subject_id, NEW.teacher_id, NEW.academic_year_id, NEW.type, NEW.title, NEW.weight, NEW.assessed_at
      FROM assessments a WHERE a.id = NEW.assessment_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_grades_fill_from_assessment
  BEFORE INSERT OR UPDATE OF assessment_id ON grades
  FOR EACH ROW EXECUTE FUNCTION grades_fill_from_assessment();

CREATE OR REPLACE FUNCTION assessments_sync_grades() RETURNS TRIGGER AS $$
BEGIN
  UPDATE grades
     SET subject_id = NEW.subject_id, teacher_id = NEW.teacher_id, academic_year_id = NEW.academic_year_id,
         type = NEW.type, title = NEW.title, weight = NEW.weight, assessed_at = NEW.assessed_at
   WHERE assessment_id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_assessments_sync_grades
  AFTER UPDATE OF subject_id, teacher_id, academic_year_id, type, title, weight, assessed_at ON assessments
  FOR EACH ROW EXECUTE FUNCTION assessments_sync_grades();

-- -----------------------------------------------------------------------------
-- 7. KEUANGAN — tagihan (invoices) & transaksi payment gateway (payments)
--    Satu invoice bisa dibayar beberapa kali (cicilan / percobaan gagal),
--    sehingga transaksi gateway dipisah ke tabel payments.
-- -----------------------------------------------------------------------------
CREATE TABLE invoices (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_number   VARCHAR(40)     NOT NULL UNIQUE,   -- contoh: INV/2026/11/000123
  student_id       BIGINT          NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  academic_year_id BIGINT          REFERENCES academic_years(id) ON DELETE SET NULL,
  category         VARCHAR(50)     NOT NULL DEFAULT 'SPP', -- SPP, Uang Gedung, Seragam, dll
  description      VARCHAR(255),
  period_month     SMALLINT        CHECK (period_month BETWEEN 1 AND 12), -- untuk SPP bulanan
  period_year      SMALLINT,
  amount           NUMERIC(14,2)   NOT NULL CHECK (amount >= 0),
  discount         NUMERIC(14,2)   NOT NULL DEFAULT 0 CHECK (discount >= 0),
  amount_paid      NUMERIC(14,2)   NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status           invoice_status  NOT NULL DEFAULT 'unpaid',
  due_date         DATE            NOT NULL,
  paid_at          TIMESTAMPTZ,
  created_by       BIGINT          REFERENCES users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_invoices_discount CHECK (discount <= amount)
);
-- Cegah tagihan SPP ganda untuk siswa & periode yang sama
CREATE UNIQUE INDEX uq_invoices_spp_period
  ON invoices (student_id, category, period_year, period_month)
  WHERE period_month IS NOT NULL AND status <> 'cancelled';
CREATE INDEX idx_invoices_student_status ON invoices (student_id, status);
CREATE INDEX idx_invoices_due ON invoices (due_date) WHERE status IN ('unpaid', 'partial');

CREATE TABLE payments (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id        BIGINT          NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  gateway           VARCHAR(30)     NOT NULL,           -- midtrans, xendit, tripay, manual
  gateway_order_id  VARCHAR(100)    NOT NULL UNIQUE,    -- order_id yang dikirim ke gateway (idempotency)
  gateway_trx_id    VARCHAR(100),                       -- id transaksi dari gateway
  method            VARCHAR(50),                        -- va_bca, qris, gopay, tunai, dll
  amount            NUMERIC(14,2)   NOT NULL CHECK (amount > 0),
  status            payment_status  NOT NULL DEFAULT 'pending',
  payment_url       TEXT,                               -- snap/checkout URL
  raw_response      JSONB,                              -- payload webhook terakhir (audit)
  qr_string         TEXT,                               -- isi QRIS (dirender jadi gambar di app)
  created_by        BIGINT          REFERENCES users(id) ON DELETE SET NULL,
  paid_at           TIMESTAMPTZ,
  expired_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_payments_invoice ON payments (invoice_id);
-- Maksimal SATU pembayaran pending per tagihan (cegah dua QR aktif -> bayar dobel)
CREATE UNIQUE INDEX uq_payments_one_pending ON payments (invoice_id) WHERE status = 'pending';
CREATE INDEX idx_payments_pending_expiry ON payments (expired_at) WHERE status = 'pending';

-- Log setiap notifikasi (webhook) dari payment gateway — untuk audit (lihat migrations/004_payments.sql)
CREATE TABLE payment_notifications (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gateway          VARCHAR(30)  NOT NULL,
  order_id         VARCHAR(100),
  transaction_status VARCHAR(30),
  signature_valid  BOOLEAN      NOT NULL,
  payload          JSONB        NOT NULL,
  result           VARCHAR(50),                -- processed / ignored / rejected / error
  error_message    TEXT,
  received_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_payment_notifications_order ON payment_notifications (order_id);

-- -----------------------------------------------------------------------------
-- 8. LOG NOTIFIKASI — audit setiap pesan WhatsApp/Email yang dikirim
-- -----------------------------------------------------------------------------
CREATE TABLE notification_logs (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  channel         notif_channel  NOT NULL DEFAULT 'whatsapp',
  recipient_user  BIGINT         REFERENCES users(id) ON DELETE SET NULL,
  recipient       VARCHAR(150)   NOT NULL,               -- nomor WA / email tujuan
  event_type      VARCHAR(50)    NOT NULL,               -- attendance.absent, invoice.reminder, ...
  reference_table VARCHAR(50),                           -- contoh: 'attendances'
  reference_id    BIGINT,
  message         TEXT           NOT NULL,
  status          notif_status   NOT NULL DEFAULT 'queued',
  provider_response JSONB,
  error_message   TEXT,
  sent_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_notification_logs_ref ON notification_logs (reference_table, reference_id);
CREATE INDEX idx_notification_logs_status ON notification_logs (status, created_at);

-- -----------------------------------------------------------------------------
-- 9. REFRESH TOKEN — sesi login per perangkat (lihat juga migrations/002_auth.sql)
--    * Disimpan sebagai HASH SHA-256: jika database bocor, token tidak bisa dipakai.
--    * family_id: rangkaian token hasil rotasi dari satu kali login. Token lama yang
--      dipakai ulang (indikasi dicuri) -> seluruh family dicabut.
-- -----------------------------------------------------------------------------
CREATE TABLE refresh_tokens (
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
CREATE INDEX idx_refresh_tokens_user   ON refresh_tokens (user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_refresh_tokens_family ON refresh_tokens (family_id);
CREATE INDEX idx_refresh_tokens_expiry ON refresh_tokens (expires_at);

-- -----------------------------------------------------------------------------
-- Pasang trigger updated_at ke semua tabel yang memiliki kolom tersebut
-- -----------------------------------------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN
    SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'updated_at'
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%1$s_updated_at BEFORE UPDATE ON %1$I
         FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t);
  END LOOP;
END $$;

COMMIT;
