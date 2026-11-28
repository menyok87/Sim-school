-- =============================================================================
--  Data contoh untuk development & testing.  Semua password: password123
--  psql "$DATABASE_URL" -f database/seed.sql
-- =============================================================================
BEGIN;

INSERT INTO users (role, name, username, email, phone, password_hash) VALUES
  ('admin',     'Administrator',   'admin',  'admin@sekolah.test',  '081100000001', '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu'),
  ('guru',      'Budi Santoso',    'budi',   'budi@sekolah.test',   '081200000002', '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu'),
  ('guru',      'Sari Wulandari',  'sari',   'sari@sekolah.test',   '081200000003', '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu'),
  ('siswa',     'Andi Pratama',    'andi',   NULL,                  NULL,           '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu'),
  ('siswa',     'Bunga Lestari',   'bunga',  NULL,                  NULL,           '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu'),
  ('siswa',     'Citra Maharani',  'citra',  NULL,                  NULL,           '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu'),
  ('orang_tua', 'Dedi Pratama',    'dedi',   NULL,                  '081234567890', '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu'),
  ('orang_tua', 'Eko Lestari',     'eko',    NULL,                  '0812-3456-7891', '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu'),
  ('orang_tua', 'Fitri Lestari',   'fitri',  NULL,                  '+62 812 3456 7892', '$2b$10$EH3Exls11gYIk2DVtS38v.fgl6SN0128wvH2fdlORq1ASfyPFiNvu');

INSERT INTO teachers (user_id, nip, gender)
SELECT id, v.nip, v.gender::gender_type FROM users
JOIN (VALUES ('budi', '198001012005011001', 'L'), ('sari', '198502022010012002', 'P')) AS v(username, nip, gender)
  USING (username);

INSERT INTO parents (user_id, occupation)
SELECT id, 'Wiraswasta' FROM users WHERE role = 'orang_tua';

INSERT INTO academic_years (name, semester, start_date, end_date, is_active)
VALUES ('2026/2027', 'ganjil', '2026-07-13', '2026-12-19', TRUE);

INSERT INTO majors (code, name) VALUES ('IPA', 'Ilmu Pengetahuan Alam'), ('IPS', 'Ilmu Pengetahuan Sosial');

INSERT INTO classes (academic_year_id, major_id, homeroom_teacher_id, grade_level, name)
SELECT ay.id, m.id, t.id, 11, 'XI IPA 1'
FROM academic_years ay, majors m, teachers t JOIN users u ON u.id = t.user_id
WHERE ay.is_active AND m.code = 'IPA' AND u.username = 'budi';

INSERT INTO students (user_id, class_id, nis, nisn, gender)
SELECT u.id, c.id, v.nis, v.nisn, v.gender::gender_type
FROM (VALUES ('andi', '2425001', '0091234501', 'L'),
             ('bunga', '2425002', '0091234502', 'P'),
             ('citra', '2425003', '0091234503', 'P')) AS v(username, nis, nisn, gender)
JOIN users u ON u.username = v.username
CROSS JOIN classes c WHERE c.name = 'XI IPA 1';

-- Andi: 1 orang tua | Bunga: ayah & ibu | Citra: tanpa kontak (uji kasus notifikasi gagal)
INSERT INTO student_parents (student_id, parent_id, relationship, is_primary)
SELECT s.id, p.id, v.rel, v.is_primary
FROM (VALUES ('andi', 'dedi', 'ayah', TRUE),
             ('bunga', 'eko', 'ayah', TRUE),
             ('bunga', 'fitri', 'ibu', FALSE)) AS v(student, parent, rel, is_primary)
JOIN users su ON su.username = v.student JOIN students s ON s.user_id = su.id
JOIN users pu ON pu.username = v.parent  JOIN parents  p ON p.user_id = pu.id;

INSERT INTO subjects (code, name, kkm, major_id) VALUES
  ('MTK-W', 'Matematika Wajib', 75, NULL),
  ('FIS',   'Fisika', 75, (SELECT id FROM majors WHERE code = 'IPA'));

-- Jadwal: day_of_week ISO (1 = Senin ... 6 = Sabtu)
INSERT INTO schedules (academic_year_id, class_id, subject_id, teacher_id, day_of_week, start_time, end_time, room)
SELECT ay.id, c.id, sb.id, t.id, v.dow, v.st::time, v.et::time, v.room
FROM (VALUES ('MTK-W', 'budi', 1, '07:00', '08:30', 'R-201'),
             ('FIS',   'sari', 1, '08:30', '10:00', 'Lab Fisika'),
             ('MTK-W', 'budi', 6, '07:00', '08:30', 'R-201')) AS v(subject, teacher, dow, st, et, room)
JOIN subjects sb ON sb.code = v.subject
JOIN users tu ON tu.username = v.teacher JOIN teachers t ON t.user_id = tu.id
CROSS JOIN academic_years ay CROSS JOIN classes c
WHERE ay.is_active AND c.name = 'XI IPA 1';

INSERT INTO invoices (invoice_number, student_id, academic_year_id, category, description, period_month, period_year, amount, due_date)
SELECT 'INV/2026/11/' || LPAD(s.id::text, 6, '0'), s.id, c.academic_year_id, 'SPP', 'SPP November 2026', 11, 2026, 350000, '2026-11-10'
FROM students s JOIN classes c ON c.id = s.class_id;

-- Contoh penilaian Matematika XI IPA 1 + nilai (kolom lain di grades diisi trigger)
INSERT INTO assessments (academic_year_id, class_id, subject_id, teacher_id, created_by, type, title, assessed_at, weight)
SELECT ay.id, c.id, sb.id, t.id, t.user_id, v.type::grade_type, v.title, v.d::date, v.w
FROM (VALUES ('tugas', 'Tugas 1 - Matriks', '2026-08-10', 1),
             ('uh', 'UH 1 - Matriks', '2026-08-24', 2),
             ('uts', 'UTS Ganjil', '2026-09-28', 3)) AS v(type, title, d, w)
CROSS JOIN academic_years ay CROSS JOIN classes c CROSS JOIN subjects sb
JOIN teachers t ON TRUE JOIN users tu ON tu.id = t.user_id AND tu.username = 'budi'
WHERE ay.is_active AND c.name = 'XI IPA 1' AND sb.code = 'MTK-W';

INSERT INTO grades (assessment_id, student_id, score)
SELECT a.id, s.id, v.score
FROM (VALUES ('Tugas 1 - Matriks', 'andi', 85), ('Tugas 1 - Matriks', 'bunga', 92), ('Tugas 1 - Matriks', 'citra', 70),
             ('UH 1 - Matriks', 'andi', 78), ('UH 1 - Matriks', 'bunga', 88), ('UH 1 - Matriks', 'citra', 64),
             ('UTS Ganjil', 'andi', 80), ('UTS Ganjil', 'bunga', 95), ('UTS Ganjil', 'citra', 68)) AS v(title, username, score)
JOIN assessments a ON a.title = v.title
JOIN users u ON u.username = v.username JOIN students s ON s.user_id = u.id;

-- Titik lokasi sekolah untuk presensi GPS (ganti dengan koordinat sekolah Anda)
INSERT INTO geofences (name, latitude, longitude, radius_m)
VALUES ('Kampus Utama', -6.175392, 106.827153, 150);

COMMIT;
