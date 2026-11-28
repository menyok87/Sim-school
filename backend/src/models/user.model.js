/**
 * Model: users (+ profil per role untuk endpoint /auth/me)
 */
import { pool } from '../config/database.js';

// Kolom aman untuk dikirim ke client (TANPA password_hash)
const PUBLIC_COLUMNS = 'id, role, name, username, email, phone, avatar_url, last_login_at';

/**
 * Cari user aktif (belum di-soft-delete) berdasarkan username ATAU email.
 * Mengembalikan password_hash — hanya untuk proses login, jangan dikirim ke client.
 */
export async function findByIdentifierForLogin(identifier, db = pool) {
  const { rows } = await db.query(
    `SELECT id, role, name, username, email, password_hash, is_active,
            failed_login_attempts, locked_until
       FROM users
      WHERE deleted_at IS NULL
        AND (LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1))
      LIMIT 1`,
    [identifier],
  );
  return rows[0] ?? null;
}

export async function findById(id, db = pool) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, is_active FROM users WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  return rows[0] ?? null;
}

export async function findPasswordHash(id, db = pool) {
  const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1 AND deleted_at IS NULL', [id]);
  return rows[0]?.password_hash ?? null;
}

/**
 * Catat percobaan login gagal secara atomik & kunci akun jika melewati batas.
 * Semua ekspresi SET membaca nilai LAMA baris, dan UPDATE mengunci baris,
 * sehingga request paralel tetap terhitung dengan benar.
 *  - Jika sebelumnya pernah terkunci (lock sudah lewat), hitungan mulai lagi dari 1.
 */
export async function recordFailedLogin(id, maxAttempts, lockMinutes, db = pool) {
  const { rows } = await db.query(
    `UPDATE users
        SET failed_login_attempts = CASE WHEN locked_until IS NOT NULL THEN 1
                                         ELSE failed_login_attempts + 1 END,
            locked_until = CASE
              WHEN (CASE WHEN locked_until IS NOT NULL THEN 1 ELSE failed_login_attempts + 1 END) >= $2
              THEN NOW() + make_interval(mins => $3)
              ELSE NULL END
      WHERE id = $1
      RETURNING failed_login_attempts, locked_until`,
    [id, maxAttempts, lockMinutes],
  );
  return rows[0];
}

export async function recordSuccessfulLogin(id, db = pool) {
  await db.query(
    `UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = $1`,
    [id],
  );
}

export async function updatePassword(id, passwordHash, db = pool) {
  await db.query(
    'UPDATE users SET password_hash = $2, password_changed_at = NOW() WHERE id = $1',
    [id, passwordHash],
  );
}

/**
 * Data profil sesuai role, dipakai frontend untuk menentukan menu & konteks
 * (mis. siswa butuh student_id untuk melihat riwayat presensinya sendiri).
 */
export async function findRoleProfile(user, db = pool) {
  switch (user.role) {
    case 'guru': {
      const { rows } = await db.query(
        `SELECT t.id AS teacher_id, t.nip,
                COALESCE(json_agg(json_build_object('id', c.id, 'name', c.name) ORDER BY c.name)
                         FILTER (WHERE c.id IS NOT NULL), '[]') AS homeroom_classes
           FROM teachers t
           LEFT JOIN classes c ON c.homeroom_teacher_id = t.id AND c.deleted_at IS NULL
          WHERE t.user_id = $1
          GROUP BY t.id`,
        [user.id],
      );
      return rows[0] ?? null;
    }
    case 'siswa': {
      const { rows } = await db.query(
        `SELECT s.id AS student_id, s.nis, s.nisn, s.class_id, c.name AS class_name
           FROM students s
           LEFT JOIN classes c ON c.id = s.class_id
          WHERE s.user_id = $1`,
        [user.id],
      );
      return rows[0] ?? null;
    }
    case 'orang_tua': {
      const { rows } = await db.query(
        `SELECT p.id AS parent_id,
                COALESCE(json_agg(json_build_object(
                  'student_id', s.id, 'name', su.name, 'nis', s.nis,
                  'class_name', c.name, 'relationship', sp.relationship
                ) ORDER BY su.name) FILTER (WHERE s.id IS NOT NULL), '[]') AS children
           FROM parents p
           LEFT JOIN student_parents sp ON sp.parent_id = p.id
           LEFT JOIN students s  ON s.id = sp.student_id
           LEFT JOIN users su    ON su.id = s.user_id AND su.deleted_at IS NULL
           LEFT JOIN classes c   ON c.id = s.class_id
          WHERE p.user_id = $1
          GROUP BY p.id`,
        [user.id],
      );
      return rows[0] ?? null;
    }
    default:
      return null; // admin tidak punya tabel profil
  }
}
