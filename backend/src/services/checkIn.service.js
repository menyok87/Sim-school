/**
 * Check-in Service — presensi mandiri siswa dengan scan QR + lokasi GPS.
 *
 * Guru:
 *   openSession()  -> buka sesi QR untuk jadwal hari ini
 *   getQr()        -> token QR terkini (berganti tiap QR_ROTATE_SECONDS)
 *   closeSession() -> tutup lebih awal (otomatis tutup di jam selesai pelajaran)
 *
 * Siswa:
 *   checkIn()      -> validasi berlapis, lalu catat Hadir / Terlambat:
 *     1. Token QR valid & belum kedaluwarsa (anti foto QR dikirim ke grup)
 *     2. Sesi masih terbuka
 *     3. Siswa anggota kelas pada jadwal tsb
 *     4. Akurasi GPS cukup baik
 *     5. Posisi di dalam radius sekolah (geofence)
 *     6. Belum ada presensi (tidak menimpa isian guru)
 *   Status ditentukan dari jam SERVER, bukan jam HP siswa.
 *
 * Keterbatasan yang perlu diketahui: lokasi berasal dari perangkat, sehingga
 * aplikasi "fake GPS" di HP yang dimodifikasi tetap mungkin. QR berputar yang
 * hanya tampil di kelas menjadi lapisan utama; GPS adalah lapisan tambahan.
 */
import env from '../config/env.js';
import logger from '../utils/logger.js';
import ApiError from '../utils/ApiError.js';
import { distanceMeters } from '../utils/geo.js';
import { createQrToken, verifyQrToken } from '../utils/qrToken.js';
import { isoDayOfWeek, todayInSchoolTz } from '../utils/date.js';
import * as SessionModel from '../models/attendanceSession.model.js';
import * as ScheduleModel from '../models/schedule.model.js';
import * as StudentModel from '../models/student.model.js';
import * as AttendanceModel from '../models/attendance.model.js';
import * as GeofenceModel from '../models/geofence.model.js';

const MINUTE = 60_000;
const fmtTime = (d) => new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
}).format(d);

function assertOwner(user, teacherUserId) {
  if (user.role === 'admin' || user.id === teacherUserId) return;
  throw ApiError.forbidden('Anda hanya dapat mengelola sesi presensi pada jadwal yang Anda ampu');
}

const sessionClosed = () => new ApiError(
  410, 'Sesi presensi QR sudah ditutup', undefined, 'SESSION_CLOSED',
);

/** Bentuk respons sesi untuk layar guru */
async function sessionPayload(session) {
  const qr = createQrToken(session.id);
  return {
    session: {
      id: session.id,
      schedule_id: session.schedule_id,
      date: session.attendance_date,
      class_name: session.class_name,
      subject_name: session.subject_name,
      closes_at: session.closes_at,
      is_active: session.is_active,
    },
    qr_token: qr.token,
    rotates_in: qr.rotates_in,
    rotate_seconds: env.QR_ROTATE_SECONDS,
    checked_in: await SessionModel.countCheckIns(session.id),
  };
}

// --------------------------------------------------------------------------
// Guru / Admin
// --------------------------------------------------------------------------

/** POST /attendance-sessions — buka sesi QR untuk jadwal HARI INI */
export async function openSession(user, { schedule_id: scheduleId }) {
  const schedule = await ScheduleModel.findByIdWithDetails(scheduleId);
  if (!schedule) throw ApiError.notFound('Jadwal pelajaran tidak ditemukan');
  assertOwner(user, schedule.teacher_user_id);

  const date = todayInSchoolTz();
  if (isoDayOfWeek(date) !== schedule.day_of_week) {
    throw ApiError.unprocessable('Presensi QR hanya bisa dibuka pada hari jadwal tersebut berlangsung');
  }

  const { starts_at: startsAt, ends_at: endsAt } = await SessionModel.getScheduleWindow(schedule.id, date);
  const now = Date.now();
  const opensAt = startsAt.getTime() - env.CHECKIN_OPEN_BEFORE_MINUTES * MINUTE;
  if (now < opensAt) {
    throw ApiError.unprocessable(
      `Presensi QR baru bisa dibuka mulai pukul ${fmtTime(new Date(opensAt))} WIB`,
    );
  }
  if (now >= endsAt.getTime()) {
    throw ApiError.unprocessable('Jam pelajaran ini sudah selesai. Gunakan pengisian presensi manual.');
  }

  const id = await SessionModel.open({ scheduleId: schedule.id, date, openedBy: user.id, closesAt: endsAt });
  logger.info('Sesi presensi QR dibuka', { sessionId: id, scheduleId: schedule.id, userId: user.id });
  return sessionPayload(await SessionModel.findDetail(id));
}

/** GET /attendance-sessions/:id/qr — token QR terkini (dipanggil berkala oleh layar guru) */
export async function getQr(user, sessionId) {
  const session = await SessionModel.findDetail(sessionId);
  if (!session) throw ApiError.notFound('Sesi presensi tidak ditemukan');
  assertOwner(user, session.teacher_user_id);
  if (!session.is_active) throw sessionClosed();
  return sessionPayload(session);
}

/** POST /attendance-sessions/:id/close */
export async function closeSession(user, sessionId) {
  const session = await SessionModel.findDetail(sessionId);
  if (!session) throw ApiError.notFound('Sesi presensi tidak ditemukan');
  assertOwner(user, session.teacher_user_id);
  await SessionModel.close(session.id);
  return { checked_in: await SessionModel.countCheckIns(session.id) };
}

// --------------------------------------------------------------------------
// Siswa
// --------------------------------------------------------------------------

/** POST /attendances/check-in */
export async function checkIn(user, { qr_token: qrToken, latitude, longitude, accuracy }) {
  // 1. Token QR
  const verified = verifyQrToken(qrToken);
  if (!verified.ok) {
    throw verified.reason === 'EXPIRED'
      ? new ApiError(400, 'QR sudah kedaluwarsa. Scan ulang QR yang sedang tampil di layar guru.', undefined, 'QR_EXPIRED')
      : new ApiError(400, 'QR tidak dikenali. Pastikan Anda men-scan QR presensi dari guru.', undefined, 'QR_INVALID');
  }

  // 2. Sesi masih terbuka
  const session = await SessionModel.findDetail(verified.sessionId);
  if (!session) throw new ApiError(400, 'QR tidak dikenali.', undefined, 'QR_INVALID');
  if (!session.is_active) throw sessionClosed();

  // 3. Anggota kelas
  const student = await StudentModel.findByUserId(user.id);
  if (!student) throw ApiError.forbidden('Akun Anda belum terhubung dengan data siswa');
  if (student.class_id !== session.class_id) {
    throw new ApiError(403, `QR ini untuk kelas ${session.class_name}, bukan kelas Anda.`, undefined, 'WRONG_CLASS');
  }

  // Sudah presensi? (cek awal agar siswa yang scan ulang tidak perlu menunggu cek GPS)
  const existing = await AttendanceModel.findOne(session.schedule_id, student.id, session.attendance_date);
  if (existing) throw alreadyRecorded(existing);

  // 4. Akurasi GPS
  if (accuracy > env.CHECKIN_MAX_ACCURACY_M) {
    throw new ApiError(
      422,
      `Sinyal GPS kurang akurat (±${Math.round(accuracy)} m). Coba di dekat jendela/area terbuka lalu scan ulang.`,
      undefined,
      'LOCATION_INACCURATE',
    );
  }

  // 5. Geofence: cari titik sekolah terdekat
  const fences = await GeofenceModel.findActive();
  if (!fences.length) {
    throw new ApiError(422, 'Lokasi sekolah belum diatur oleh admin. Hubungi guru Anda.', undefined, 'GEOFENCE_NOT_SET');
  }
  const nearest = fences
    .map((f) => ({ ...f, distance: distanceMeters(latitude, longitude, f.latitude, f.longitude) }))
    .sort((a, b) => a.distance - b.distance)[0];

  if (nearest.distance > nearest.radius_m) {
    logger.warn('Check-in ditolak: di luar area sekolah', {
      userId: user.id, sessionId: session.id, distance: Math.round(nearest.distance), accuracy,
    });
    throw new ApiError(
      422,
      `Anda berada sekitar ${formatDistance(nearest.distance)} dari ${nearest.name}. `
        + `Presensi hanya bisa dilakukan dalam radius ${nearest.radius_m} m dari sekolah.`,
      { distance_m: Math.round(nearest.distance), radius_m: nearest.radius_m },
      'OUTSIDE_SCHOOL',
    );
  }

  // 6. Hadir / Terlambat berdasarkan jam server
  const lateAfter = session.starts_at.getTime() + env.CHECKIN_LATE_MINUTES * MINUTE;
  const status = Date.now() <= lateAfter ? 'hadir' : 'terlambat';

  const row = await AttendanceModel.insertCheckIn({
    scheduleId: session.schedule_id,
    studentId: student.id,
    date: session.attendance_date,
    status,
    recordedBy: user.id,
    sessionId: session.id,
    latitude,
    longitude,
    accuracy,
    distance: Math.round(nearest.distance * 10) / 10,
  });

  // Kalah balapan dengan request lain (double tap / guru mengisi bersamaan)
  if (!row) throw alreadyRecorded(await AttendanceModel.findOne(session.schedule_id, student.id, session.attendance_date));

  return {
    status: row.status,
    checked_in_at: row.checked_in_at,
    distance_m: row.distance_m,
    date: session.attendance_date,
    class_name: session.class_name,
    subject_name: session.subject_name,
    start_time: session.start_time,
    end_time: session.end_time,
  };
}

const formatDistance = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`);

function alreadyRecorded(existing) {
  const label = existing?.status ? existing.status.toUpperCase() : 'tercatat';
  return new ApiError(
    409,
    existing?.method === 'qr'
      ? `Anda sudah presensi untuk pelajaran ini (${label}).`
      : `Presensi Anda untuk pelajaran ini sudah diisi guru (${label}). Hubungi guru jika ada kekeliruan.`,
    { status: existing?.status, method: existing?.method },
    'ALREADY_RECORDED',
  );
}
