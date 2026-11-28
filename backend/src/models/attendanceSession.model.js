/**
 * Model: attendance_sessions — sesi presensi QR yang dibuka guru.
 *
 * Waktu mulai/selesai pelajaran dihitung di PostgreSQL:
 *   (tanggal + jam) AT TIME ZONE 'Asia/Jakarta'  -> TIMESTAMPTZ yang benar
 * sehingga tidak bergantung pada timezone server Node.js.
 */
import { pool } from '../config/database.js';

const SCHOOL_TZ = 'Asia/Jakarta';

/** Kolom detail sesi + jadwal (dipakai beberapa query di bawah) */
const DETAIL_SELECT = `
  SELECT se.id, se.schedule_id, se.attendance_date, se.opened_at, se.closes_at, se.closed_at,
         (se.closed_at IS NULL AND se.closes_at > NOW()) AS is_active,
         sc.class_id, sc.start_time, sc.end_time,
         ((se.attendance_date + sc.start_time) AT TIME ZONE '${SCHOOL_TZ}') AS starts_at,
         c.name AS class_name, sb.name AS subject_name,
         t.user_id AS teacher_user_id
    FROM attendance_sessions se
    JOIN schedules sc ON sc.id = se.schedule_id
    JOIN classes  c  ON c.id  = sc.class_id
    JOIN subjects sb ON sb.id = sc.subject_id
    JOIN teachers t  ON t.id  = sc.teacher_id`;

/** Jam mulai & selesai jadwal pada tanggal tertentu sebagai TIMESTAMPTZ */
export async function getScheduleWindow(scheduleId, date, db = pool) {
  const { rows } = await db.query(
    `SELECT (($2::date + start_time) AT TIME ZONE '${SCHOOL_TZ}') AS starts_at,
            (($2::date + end_time)   AT TIME ZONE '${SCHOOL_TZ}') AS ends_at
       FROM schedules WHERE id = $1`,
    [scheduleId, date],
  );
  return rows[0] ?? null;
}

/**
 * Buka sesi (atau buka kembali sesi yang sudah ditutup) untuk jadwal & tanggal tsb.
 * Satu jadwal hanya punya satu sesi per tanggal (UNIQUE) -> aman dari klik ganda.
 */
export async function open({ scheduleId, date, openedBy, closesAt }, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO attendance_sessions (schedule_id, attendance_date, opened_by, closes_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (schedule_id, attendance_date) DO UPDATE
        SET closed_at = NULL, opened_by = EXCLUDED.opened_by, closes_at = EXCLUDED.closes_at
     RETURNING id`,
    [scheduleId, date, openedBy, closesAt],
  );
  return rows[0].id;
}

export async function findDetail(id, db = pool) {
  const { rows } = await db.query(`${DETAIL_SELECT} WHERE se.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function findBySchedule(scheduleId, date, db = pool) {
  const { rows } = await db.query(`${DETAIL_SELECT} WHERE se.schedule_id = $1 AND se.attendance_date = $2`, [scheduleId, date]);
  return rows[0] ?? null;
}

export async function close(id, db = pool) {
  await db.query('UPDATE attendance_sessions SET closed_at = NOW() WHERE id = $1 AND closed_at IS NULL', [id]);
}

/** Jumlah siswa yang sudah presensi lewat QR pada sesi ini */
export async function countCheckIns(id, db = pool) {
  const { rows } = await db.query(
    "SELECT COUNT(*)::int AS total FROM attendances WHERE session_id = $1 AND method = 'qr'",
    [id],
  );
  return rows[0].total;
}
