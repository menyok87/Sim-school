/**
 * Model: assessments (penilaian) & grades (nilai per siswa).
 * Semua query dibatasi ke tahun ajaran AKTIF kecuali disebutkan lain.
 */
import { pool } from '../config/database.js';

const ACTIVE_YEAR = '(SELECT id FROM academic_years WHERE is_active)';

/**
 * Kelas + mapel yang diajar guru (diturunkan dari jadwal tahun ajaran aktif).
 * @param {number|null} teacherUserId  null = semua (admin)
 */
export async function findTeachingAssignments(teacherUserId, db = pool) {
  const { rows } = await db.query(
    `SELECT DISTINCT ON (c.id, sb.id)
            c.id AS class_id, c.name AS class_name,
            sb.id AS subject_id, sb.name AS subject_name, sb.code AS subject_code, sb.kkm,
            tu.name AS teacher_name,
            (SELECT COUNT(*)::int FROM students s JOIN users su ON su.id = s.user_id
              WHERE s.class_id = c.id AND su.deleted_at IS NULL AND su.is_active) AS total_students,
            (SELECT COUNT(*)::int FROM assessments a
              WHERE a.class_id = c.id AND a.subject_id = sb.id AND a.academic_year_id = ${ACTIVE_YEAR}) AS total_assessments
       FROM schedules sc
       JOIN classes c   ON c.id = sc.class_id AND c.deleted_at IS NULL
       JOIN subjects sb ON sb.id = sc.subject_id
       JOIN teachers t  ON t.id = sc.teacher_id
       JOIN users tu    ON tu.id = t.user_id
      WHERE sc.academic_year_id = ${ACTIVE_YEAR}
        AND ($1::bigint IS NULL OR t.user_id = $1)
      ORDER BY c.id, sb.id`,
    [teacherUserId],
  );
  return rows.sort((a, b) => a.class_name.localeCompare(b.class_name) || a.subject_name.localeCompare(b.subject_name));
}

/** Apakah guru mengajar mapel ini di kelas ini (tahun ajaran aktif)? */
export async function isTeaching(teacherUserId, classId, subjectId, db = pool) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM schedules sc JOIN teachers t ON t.id = sc.teacher_id
      WHERE t.user_id = $1 AND sc.class_id = $2 AND sc.subject_id = $3
        AND sc.academic_year_id = ${ACTIVE_YEAR}
      LIMIT 1`,
    [teacherUserId, classId, subjectId],
  );
  return rowCount > 0;
}

/** Info kelas + mapel (untuk judul halaman & KKM) */
export async function findClassSubject(classId, subjectId, db = pool) {
  const { rows } = await db.query(
    `SELECT c.id AS class_id, c.name AS class_name, sb.id AS subject_id, sb.name AS subject_name, sb.kkm,
            ${ACTIVE_YEAR} AS academic_year_id
       FROM classes c, subjects sb
      WHERE c.id = $1 AND sb.id = $2 AND c.deleted_at IS NULL AND sb.deleted_at IS NULL`,
    [classId, subjectId],
  );
  return rows[0] ?? null;
}

/** Guru (teachers.id) pengampu mapel di kelas tsb — dicatat di penilaian */
export async function findTeacherIdForClassSubject(classId, subjectId, preferUserId, db = pool) {
  const { rows } = await db.query(
    `SELECT t.id FROM schedules sc JOIN teachers t ON t.id = sc.teacher_id
      WHERE sc.class_id = $1 AND sc.subject_id = $2 AND sc.academic_year_id = ${ACTIVE_YEAR}
      ORDER BY (t.user_id = $3) DESC
      LIMIT 1`,
    [classId, subjectId, preferUserId ?? 0],
  );
  return rows[0]?.id ?? null;
}

/** Daftar penilaian satu kelas+mapel beserta statistik nilainya */
export async function list(classId, subjectId, db = pool) {
  const { rows } = await db.query(
    `SELECT a.id, a.type, a.title, a.description, a.assessed_at, a.weight, a.created_at,
            COUNT(g.id)::int AS graded,
            ROUND(AVG(g.score), 2) AS average,
            MIN(g.score) AS lowest,
            MAX(g.score) AS highest,
            COUNT(*) FILTER (WHERE g.score < sb.kkm)::int AS below_kkm
       FROM assessments a
       JOIN subjects sb ON sb.id = a.subject_id
       LEFT JOIN grades g ON g.assessment_id = a.id
      WHERE a.class_id = $1 AND a.subject_id = $2 AND a.academic_year_id = ${ACTIVE_YEAR}
      GROUP BY a.id
      ORDER BY a.assessed_at DESC, a.id DESC`,
    [classId, subjectId],
  );
  return rows;
}

export async function findById(id, db = pool) {
  const { rows } = await db.query(
    `SELECT a.*, c.name AS class_name, sb.name AS subject_name, sb.kkm
       FROM assessments a
       JOIN classes c   ON c.id = a.class_id
       JOIN subjects sb ON sb.id = a.subject_id
      WHERE a.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function create(a, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO assessments (academic_year_id, class_id, subject_id, teacher_id, created_by, type, title, description, assessed_at, weight)
     VALUES (${ACTIVE_YEAR}, $1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [a.classId, a.subjectId, a.teacherId, a.createdBy, a.type, a.title, a.description ?? null, a.assessedAt, a.weight],
  );
  return rows[0].id;
}

/** Ubah sebagian kolom; trigger DB menyalin perubahan ke semua nilai penilaian ini */
export async function update(id, patch, db = pool) {
  const map = { type: 'type', title: 'title', description: 'description', assessed_at: 'assessed_at', weight: 'weight' };
  const sets = [];
  const params = [id];
  for (const [key, col] of Object.entries(map)) {
    if (patch[key] !== undefined) {
      params.push(patch[key]);
      sets.push(`${col} = $${params.length}`);
    }
  }
  if (sets.length) await db.query(`UPDATE assessments SET ${sets.join(', ')} WHERE id = $1`, params);
}

export async function remove(id, db = pool) {
  await db.query('DELETE FROM assessments WHERE id = $1', [id]); // nilai ikut terhapus (ON DELETE CASCADE)
}

/** Lembar nilai: semua siswa aktif di kelas + nilainya (null jika belum dinilai) */
export async function findSheet(assessmentId, classId, db = pool) {
  const { rows } = await db.query(
    `SELECT s.id AS student_id, s.nis, u.name AS student_name, g.score, g.note, g.updated_at
       FROM students s
       JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL AND u.is_active
       LEFT JOIN grades g ON g.student_id = s.id AND g.assessment_id = $1
      WHERE s.class_id = $2
      ORDER BY u.name`,
    [assessmentId, classId],
  );
  return rows;
}

/** Simpan banyak nilai sekaligus (UPSERT). Kolom lain di grades diisi trigger. */
export async function upsertScores(assessmentId, records, db = pool) {
  if (!records.length) return 0;
  const { rowCount } = await db.query(
    `INSERT INTO grades (assessment_id, student_id, score, note)
     SELECT $1, r.student_id, r.score, r.note
       FROM UNNEST($2::bigint[], $3::numeric[], $4::text[]) AS r(student_id, score, note)
     ON CONFLICT (assessment_id, student_id) WHERE assessment_id IS NOT NULL
     DO UPDATE SET score = EXCLUDED.score, note = EXCLUDED.note`,
    [assessmentId, records.map((r) => r.student_id), records.map((r) => r.score), records.map((r) => r.note ?? null)],
  );
  return rowCount;
}

/** Hapus nilai (guru mengosongkan kolom nilai) */
export async function deleteScores(assessmentId, studentIds, db = pool) {
  if (!studentIds.length) return 0;
  const { rowCount } = await db.query(
    'DELETE FROM grades WHERE assessment_id = $1 AND student_id = ANY($2::bigint[])',
    [assessmentId, studentIds],
  );
  return rowCount;
}

/** Semua nilai satu kelas+mapel (untuk rekap) */
export async function findGradesForClassSubject(classId, subjectId, db = pool) {
  const { rows } = await db.query(
    `SELECT g.assessment_id, g.student_id, g.score
       FROM grades g JOIN assessments a ON a.id = g.assessment_id
      WHERE a.class_id = $1 AND a.subject_id = $2 AND a.academic_year_id = ${ACTIVE_YEAR}`,
    [classId, subjectId],
  );
  return rows;
}

/** Daftar siswa aktif di kelas */
export async function findClassStudents(classId, db = pool) {
  const { rows } = await db.query(
    `SELECT s.id AS student_id, s.nis, u.name AS student_name
       FROM students s JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL AND u.is_active
      WHERE s.class_id = $1 ORDER BY u.name`,
    [classId],
  );
  return rows;
}

/**
 * Rapor nilai satu siswa: semua penilaian di kelasnya (tahun ajaran aktif)
 * beserta nilainya (null = belum dinilai), dikelompokkan per mapel di service.
 */
export async function findStudentReport(studentId, db = pool) {
  const { rows } = await db.query(
    `SELECT sb.id AS subject_id, sb.name AS subject_name, sb.code AS subject_code, sb.kkm,
            a.id AS assessment_id, a.type, a.title, a.assessed_at, a.weight,
            g.score, g.note
       FROM students s
       JOIN assessments a ON a.class_id = s.class_id AND a.academic_year_id = ${ACTIVE_YEAR}
       JOIN subjects sb   ON sb.id = a.subject_id
       LEFT JOIN grades g ON g.assessment_id = a.id AND g.student_id = s.id
      WHERE s.id = $1
      ORDER BY sb.name, a.assessed_at, a.id`,
    [studentId],
  );
  return rows;
}
