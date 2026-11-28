-- =============================================================================
--  Migrasi 005 — Input nilai berbasis penilaian (assessment)
--  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/005_assessments.sql
--  (Instalasi baru cukup menjalankan schema.sql, yang sudah memuat perubahan ini.)
-- =============================================================================
BEGIN;

-- Satu penilaian = satu kegiatan menilai satu kelas pada satu mapel,
-- mis. "UH Bab 3 - Vektor" untuk XI IPA 1 / Matematika. Nilai tiap siswa ada di grades.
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
CREATE TRIGGER trg_assessments_updated_at BEFORE UPDATE ON assessments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE grades ADD COLUMN assessment_id BIGINT REFERENCES assessments(id) ON DELETE CASCADE;
-- Satu siswa hanya punya satu nilai per penilaian (kunci UPSERT)
CREATE UNIQUE INDEX uq_grades_assessment_student ON grades (assessment_id, student_id) WHERE assessment_id IS NOT NULL;

-- Kolom mapel/jenis/judul/bobot/tanggal di grades disalin dari penilaiannya
-- (memudahkan query rapor). Trigger menjaga salinan itu SELALU sama:
--  1) saat nilai disimpan, kolom diisi dari assessment;
--  2) saat assessment diubah (judul, bobot, ...), semua nilainya ikut diperbarui.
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

COMMIT;
