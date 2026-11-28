/**
 * Model: students (+ relasi student_parents)
 */
import { pool } from '../config/database.js';

/**
 * Dari daftar student_id, kembalikan ID yang TIDAK terdaftar di kelas tsb.
 * Dipakai untuk memastikan guru tidak mengisi presensi siswa kelas lain.
 * @returns {Promise<number[]>}
 */
export async function findIdsNotInClass(studentIds, classId, db = pool) {
  const { rows } = await db.query(
    `SELECT req.id
       FROM UNNEST($1::bigint[]) AS req(id)
       LEFT JOIN students s
              ON s.id = req.id AND s.class_id = $2
       LEFT JOIN users u
              ON u.id = s.user_id AND u.deleted_at IS NULL AND u.is_active
      WHERE u.id IS NULL`,
    [studentIds, classId],
  );
  return rows.map((r) => r.id);
}

export async function findById(id, db = pool) {
  const { rows } = await db.query(
    `SELECT s.id, s.user_id, s.class_id, s.nis, u.name
       FROM students s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND u.deleted_at IS NULL`,
    [id],
  );
  return rows[0] ?? null;
}

/** Apakah user (role orang_tua) adalah orang tua/wali dari siswa tsb? */
export async function isChildOfParentUser(studentId, parentUserId, db = pool) {
  const { rowCount } = await db.query(
    `SELECT 1
       FROM student_parents sp
       JOIN parents p ON p.id = sp.parent_id
      WHERE sp.student_id = $1 AND p.user_id = $2`,
    [studentId, parentUserId],
  );
  return rowCount > 0;
}

/** Profil siswa berdasarkan akun login (role siswa) */
export async function findByUserId(userId, db = pool) {
  const { rows } = await db.query(
    `SELECT s.id, s.user_id, s.class_id, s.nis, u.name
       FROM students s
       JOIN users u ON u.id = s.user_id
      WHERE s.user_id = $1 AND u.deleted_at IS NULL AND u.is_active`,
    [userId],
  );
  return rows[0] ?? null;
}

/** ID siswa yang menjadi anak dari user orang tua tsb */
export async function findChildIdsOfParentUser(parentUserId, db = pool) {
  const { rows } = await db.query(
    `SELECT sp.student_id FROM student_parents sp
       JOIN parents p ON p.id = sp.parent_id
      WHERE p.user_id = $1`,
    [parentUserId],
  );
  return rows.map((r) => r.student_id);
}

/** Kontak orang tua (yang punya nomor HP) dari seorang siswa */
export async function findParentContacts(studentId, db = pool) {
  const { rows } = await db.query(
    `SELECT pu.id AS user_id, pu.name, pu.phone
       FROM student_parents sp
       JOIN parents p ON p.id = sp.parent_id
       JOIN users pu  ON pu.id = p.user_id AND pu.deleted_at IS NULL AND pu.is_active
      WHERE sp.student_id = $1 AND pu.phone IS NOT NULL
      ORDER BY sp.is_primary DESC`,
    [studentId],
  );
  return rows;
}
