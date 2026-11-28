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
