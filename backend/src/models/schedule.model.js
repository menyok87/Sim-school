/**
 * Model: schedules
 * Hanya berisi query SQL murni — tanpa logika bisnis.
 * Parameter `db` opsional: pool (default) atau client transaksi.
 */
import { pool } from '../config/database.js';

/**
 * Ambil jadwal beserta info kelas, mapel & guru pengampu.
 * @returns {Promise<object|null>}
 */
export async function findByIdWithDetails(id, db = pool) {
  const { rows } = await db.query(
    `SELECT sc.id, sc.class_id, sc.subject_id, sc.teacher_id, sc.academic_year_id,
            sc.day_of_week, sc.start_time, sc.end_time, sc.room,
            c.name   AS class_name,
            sb.name  AS subject_name,
            t.user_id AS teacher_user_id,
            u.name   AS teacher_name
       FROM schedules sc
       JOIN classes  c  ON c.id  = sc.class_id
       JOIN subjects sb ON sb.id = sc.subject_id
       JOIN teachers t  ON t.id  = sc.teacher_id
       JOIN users    u  ON u.id  = t.user_id
      WHERE sc.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Jadwal pada satu hari (tahun ajaran aktif) beserta progres presensi di tanggal tsb.
 * @param {object} p
 * @param {string} p.date            'YYYY-MM-DD' (untuk menghitung presensi yang sudah diisi)
 * @param {number} p.dayOfWeek       1 = Senin ... 7 = Minggu
 * @param {number|null} p.teacherUserId  filter guru pengampu; null = semua (admin)
 */
export async function findByDay({ date, dayOfWeek, teacherUserId = null }, db = pool) {
  const { rows } = await db.query(
    `SELECT sc.id, sc.day_of_week, sc.start_time, sc.end_time, sc.room,
            c.id AS class_id, c.name AS class_name,
            sb.name AS subject_name,
            u.name AS teacher_name,
            (SELECT COUNT(*)::int
               FROM students s
               JOIN users su ON su.id = s.user_id AND su.deleted_at IS NULL AND su.is_active
              WHERE s.class_id = sc.class_id) AS total_students,
            (SELECT COUNT(*)::int
               FROM attendances a
              WHERE a.schedule_id = sc.id AND a.attendance_date = $1) AS recorded
       FROM schedules sc
       JOIN academic_years ay ON ay.id = sc.academic_year_id AND ay.is_active
       JOIN classes  c  ON c.id  = sc.class_id AND c.deleted_at IS NULL
       JOIN subjects sb ON sb.id = sc.subject_id
       JOIN teachers t  ON t.id  = sc.teacher_id
       JOIN users    u  ON u.id  = t.user_id
      WHERE sc.day_of_week = $2
        AND ($3::bigint IS NULL OR t.user_id = $3)
      ORDER BY sc.start_time, c.name`,
    [date, dayOfWeek, teacherUserId],
  );
  return rows;
}
