/**
 * Model: attendances
 *
 * Seluruh query presensi dikumpulkan di sini. Model TIDAK tahu tentang
 * HTTP, role, maupun WhatsApp — itu urusan service/controller.
 */
import { pool } from '../config/database.js';

/** Status yang memicu notifikasi WhatsApp ke orang tua */
export const NOTIFIABLE_STATUSES = Object.freeze(['alpa', 'bolos']);

/**
 * Simpan presensi satu jadwal sekaligus (bulk UPSERT) dalam SATU query.
 *
 * - Data baru  -> INSERT
 * - Data lama  -> UPDATE status/catatan (guru mengoreksi presensi)
 * - Jika status berubah, parent_notified_at di-reset ke NULL agar orang tua
 *   menerima notifikasi untuk status yang baru (mis. dari 'hadir' -> 'bolos').
 *
 * UNNEST dipakai agar 40 siswa = 1 round-trip, bukan 40 query.
 *
 * @param {object} p
 * @param {number} p.scheduleId
 * @param {string} p.date        'YYYY-MM-DD'
 * @param {number} p.recordedBy  users.id pencatat
 * @param {{student_id:number,status:string,note?:string|null}[]} p.records
 */
export async function bulkUpsert({ scheduleId, date, recordedBy, records }, db = pool) {
  const studentIds = records.map((r) => r.student_id);
  const statuses = records.map((r) => r.status);
  const notes = records.map((r) => r.note ?? null);

  const { rows } = await db.query(
    `INSERT INTO attendances (schedule_id, student_id, attendance_date, status, note, recorded_by)
     SELECT $1, r.student_id, $2, r.status::attendance_status, r.note, $3
       FROM UNNEST($4::bigint[], $5::text[], $6::text[]) AS r(student_id, status, note)
     ON CONFLICT (schedule_id, student_id, attendance_date) DO UPDATE
        SET status      = EXCLUDED.status,
            note        = EXCLUDED.note,
            recorded_by = EXCLUDED.recorded_by,
            parent_notified_at = CASE
              WHEN attendances.status IS DISTINCT FROM EXCLUDED.status THEN NULL
              ELSE attendances.parent_notified_at
            END
     RETURNING id, student_id, status, note, parent_notified_at,
               -- xmax = 0 => baris hasil INSERT (bukan UPDATE)
               (xmax = 0) AS is_new`,
    [scheduleId, date, recordedBy, studentIds, statuses, notes],
  );
  return rows;
}

/**
 * Daftar presensi satu jadwal pada tanggal tertentu.
 * LEFT JOIN dari daftar siswa kelas sehingga siswa yang BELUM diabsen tetap
 * muncul (status = null) — memudahkan frontend menampilkan form presensi.
 */
export async function findByScheduleAndDate(scheduleId, classId, date, db = pool) {
  const { rows } = await db.query(
    `SELECT s.id AS student_id, s.nis, u.name AS student_name,
            a.id AS attendance_id, a.status, a.note, a.parent_notified_at, a.updated_at,
            a.method, a.checked_in_at, a.distance_m
       FROM students s
       JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL AND u.is_active
       LEFT JOIN attendances a
              ON a.student_id = s.id AND a.schedule_id = $1 AND a.attendance_date = $3
      WHERE s.class_id = $2
      ORDER BY u.name`,
    [scheduleId, classId, date],
  );
  return rows;
}

export async function findById(id, db = pool) {
  const { rows } = await db.query(
    `SELECT a.*, sc.teacher_id, sc.class_id, t.user_id AS teacher_user_id
       FROM attendances a
       JOIN schedules sc ON sc.id = a.schedule_id
       JOIN teachers  t  ON t.id  = sc.teacher_id
      WHERE a.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Update satu presensi. Reset parent_notified_at jika status berubah. */
export async function updateById(id, { status, note, recordedBy }, db = pool) {
  const { rows } = await db.query(
    `UPDATE attendances
        SET parent_notified_at = CASE WHEN status IS DISTINCT FROM $2::attendance_status
                                      THEN NULL ELSE parent_notified_at END,
            status      = $2,
            note        = COALESCE($3, note),
            recorded_by = $4
      WHERE id = $1
      RETURNING id, schedule_id, student_id, attendance_date, status, note, parent_notified_at`,
    [id, status, note ?? null, recordedBy],
  );
  return rows[0] ?? null;
}

/** Riwayat presensi seorang siswa pada rentang tanggal + rekap per status. */
export async function findStudentHistory(studentId, { from, to }, db = pool) {
  const [list, summary] = await Promise.all([
    db.query(
      `SELECT a.id, a.attendance_date, a.status, a.note,
              sb.name AS subject_name, sc.start_time, sc.end_time
         FROM attendances a
         JOIN schedules sc ON sc.id = a.schedule_id
         JOIN subjects  sb ON sb.id = sc.subject_id
        WHERE a.student_id = $1 AND a.attendance_date BETWEEN $2 AND $3
        ORDER BY a.attendance_date DESC, sc.start_time`,
      [studentId, from, to],
    ),
    db.query(
      `SELECT status, COUNT(*)::int AS total
         FROM attendances
        WHERE student_id = $1 AND attendance_date BETWEEN $2 AND $3
        GROUP BY status`,
      [studentId, from, to],
    ),
  ]);
  return { items: list.rows, summary: summary.rows };
}

/**
 * "Klaim" presensi yang perlu dinotifikasi secara ATOMIK.
 *
 * Mengisi parent_notified_at = NOW() hanya pada baris yang masih NULL dan
 * berstatus alpa/bolos. Karena UPDATE di PostgreSQL mengunci baris, dua request
 * paralel tidak akan pernah mengklaim baris yang sama -> orang tua tidak
 * menerima pesan dobel.
 *
 * @returns {Promise<number[]>} ID presensi yang berhasil diklaim
 */
export async function claimForNotification(attendanceIds, db = pool) {
  if (!attendanceIds.length) return [];
  const { rows } = await db.query(
    `UPDATE attendances
        SET parent_notified_at = NOW()
      WHERE id = ANY($1::bigint[])
        AND parent_notified_at IS NULL
        AND status = ANY($2::attendance_status[])
      RETURNING id`,
    [attendanceIds, NOTIFIABLE_STATUSES],
  );
  return rows.map((r) => r.id);
}

/** Lepas klaim jika SEMUA pengiriman gagal, agar bisa dicoba ulang nanti. */
export async function releaseNotificationClaim(attendanceId, db = pool) {
  await db.query('UPDATE attendances SET parent_notified_at = NULL WHERE id = $1', [attendanceId]);
}

/**
 * Data lengkap untuk menyusun pesan WhatsApp: siswa, kelas, mapel, jam, guru,
 * dan SEMUA kontak orang tua/wali (1 baris per orang tua).
 */
export async function findNotificationContext(attendanceIds, db = pool) {
  const { rows } = await db.query(
    `SELECT a.id AS attendance_id, a.attendance_date, a.status, a.note,
            su.name  AS student_name, s.nis,
            c.name   AS class_name,
            sb.name  AS subject_name,
            sc.start_time, sc.end_time,
            tu.name  AS teacher_name,
            pu.id    AS parent_user_id,
            pu.name  AS parent_name,
            pu.phone AS parent_phone,
            sp.relationship
       FROM attendances a
       JOIN students s        ON s.id  = a.student_id
       JOIN users su          ON su.id = s.user_id
       JOIN schedules sc      ON sc.id = a.schedule_id
       JOIN classes c         ON c.id  = sc.class_id
       JOIN subjects sb       ON sb.id = sc.subject_id
       JOIN teachers t        ON t.id  = sc.teacher_id
       JOIN users tu          ON tu.id = t.user_id
       LEFT JOIN student_parents sp ON sp.student_id = s.id
       LEFT JOIN parents p          ON p.id = sp.parent_id
       LEFT JOIN users pu           ON pu.id = p.user_id AND pu.deleted_at IS NULL AND pu.is_active
      WHERE a.id = ANY($1::bigint[])
      ORDER BY a.id, sp.is_primary DESC`,
    [attendanceIds],
  );
  return rows;
}

/**
 * Catat presensi mandiri (scan QR). TIDAK menimpa presensi yang sudah ada:
 * jika guru sudah mengisi (atau siswa sudah scan), INSERT diabaikan dan
 * fungsi mengembalikan null.
 */
export async function insertCheckIn(c, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO attendances
       (schedule_id, student_id, attendance_date, status, recorded_by, method, session_id,
        checked_in_at, latitude, longitude, location_accuracy_m, distance_m)
     VALUES ($1, $2, $3, $4, $5, 'qr', $6, NOW(), $7, $8, $9, $10)
     ON CONFLICT (schedule_id, student_id, attendance_date) DO NOTHING
     RETURNING id, status, checked_in_at, distance_m`,
    [c.scheduleId, c.studentId, c.date, c.status, c.recordedBy, c.sessionId,
      c.latitude, c.longitude, c.accuracy, c.distance],
  );
  return rows[0] ?? null;
}

export async function findOne(scheduleId, studentId, date, db = pool) {
  const { rows } = await db.query(
    `SELECT id, status, method, checked_in_at FROM attendances
      WHERE schedule_id = $1 AND student_id = $2 AND attendance_date = $3`,
    [scheduleId, studentId, date],
  );
  return rows[0] ?? null;
}
