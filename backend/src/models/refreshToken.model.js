/**
 * Model: refresh_tokens — satu baris = satu sesi login di satu perangkat
 * (atau satu generasi hasil rotasi dari sesi tersebut).
 */
import { pool } from '../config/database.js';

export async function create(
  { userId, tokenHash, familyId, deviceName, ipAddress, userAgent, expiresAt },
  db = pool,
) {
  const { rows } = await db.query(
    `INSERT INTO refresh_tokens
       (user_id, token_hash, family_id, device_name, ip_address, user_agent, expires_at)
     VALUES ($1, $2, COALESCE($3::uuid, gen_random_uuid()), $4, $5, $6, $7)
     RETURNING id, family_id`,
    [userId, tokenHash, familyId ?? null, deviceName ?? null, ipAddress ?? null,
      userAgent?.slice(0, 255) ?? null, expiresAt],
  );
  return rows[0];
}

/**
 * Pakai (konsumsi) refresh token secara ATOMIK: tandai dicabut dan kembalikan
 * barisnya hanya jika token masih aktif & belum kedaluwarsa.
 * Dua request refresh paralel dengan token yang sama -> hanya satu yang menang.
 */
export async function consume(tokenHash, db = pool) {
  const { rows } = await db.query(
    `UPDATE refresh_tokens
        SET revoked_at = NOW(), last_used_at = NOW()
      WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()
      RETURNING id, user_id, family_id, device_name, created_at`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function findByHash(tokenHash, db = pool) {
  const { rows } = await db.query(
    'SELECT id, user_id, family_id, revoked_at, replaced_by, expires_at FROM refresh_tokens WHERE token_hash = $1',
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function setReplacedBy(id, replacedById, db = pool) {
  await db.query('UPDATE refresh_tokens SET replaced_by = $2 WHERE id = $1', [id, replacedById]);
}

/** Cabut seluruh rangkaian token dari satu login (dipakai saat terdeteksi token reuse). */
export async function revokeFamily(familyId, db = pool) {
  const { rowCount } = await db.query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL',
    [familyId],
  );
  return rowCount;
}

/** Logout satu perangkat berdasarkan token. */
export async function revokeByHash(tokenHash, db = pool) {
  const { rowCount } = await db.query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
    [tokenHash],
  );
  return rowCount;
}

/** Logout satu sesi milik user tertentu (dari halaman "Perangkat yang login"). */
export async function revokeFamilyOfUser(familyId, userId, db = pool) {
  const { rowCount } = await db.query(
    `UPDATE refresh_tokens SET revoked_at = NOW()
      WHERE family_id = $1 AND user_id = $2 AND revoked_at IS NULL`,
    [familyId, userId],
  );
  return rowCount;
}

/** Logout dari semua perangkat. */
export async function revokeAllForUser(userId, db = pool) {
  const { rowCount } = await db.query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
    [userId],
  );
  return rowCount;
}

/** Daftar sesi aktif (token terakhir dari setiap family yang masih berlaku). */
export async function listActiveSessions(userId, db = pool) {
  const { rows } = await db.query(
    `SELECT DISTINCT ON (family_id)
            family_id AS session_id, device_name, ip_address, user_agent,
            created_at AS last_refreshed_at, expires_at
       FROM refresh_tokens
      WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
      ORDER BY family_id, created_at DESC`,
    [userId],
  );
  return rows.sort((a, b) => b.last_refreshed_at - a.last_refreshed_at);
}

/** Housekeeping: hapus token yang sudah kedaluwarsa/dicabut lebih dari N hari. */
export async function deleteStale(olderThanDays = 7, db = pool) {
  const { rowCount } = await db.query(
    `DELETE FROM refresh_tokens
      WHERE expires_at < NOW() - make_interval(days => $1)
         OR revoked_at < NOW() - make_interval(days => $1)`,
    [olderThanDays],
  );
  return rowCount;
}
