/**
 * Attendance Service — logika bisnis Manajemen Presensi Harian.
 *
 * Kenapa ada service layer di MVC?
 *  - Controller tetap tipis (hanya urusan HTTP: baca request, kirim response).
 *  - Model tetap murni (hanya SQL).
 *  - Aturan bisnis (siapa boleh mengisi, validasi hari, trigger WA) bisa
 *    dipakai ulang dari tempat lain: cron job, import Excel, websocket, dsb.
 */
import ApiError from '../utils/ApiError.js';
import { withTransaction } from '../config/database.js';
import { isoDayOfWeek, todayInSchoolTz } from '../utils/date.js';
import * as AttendanceModel from '../models/attendance.model.js';
import * as ScheduleModel from '../models/schedule.model.js';
import * as StudentModel from '../models/student.model.js';
import { dispatchAbsenceNotifications } from './attendanceNotification.service.js';

const DAY_NAMES = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

/**
 * Pastikan user boleh mengelola presensi pada jadwal ini.
 * Admin: semua jadwal. Guru: hanya jadwal yang ia ampu.
 */
function assertCanManageSchedule(user, teacherUserId) {
  if (user.role === 'admin') return;
  if (user.role === 'guru' && user.id === teacherUserId) return;
  throw ApiError.forbidden('Anda hanya dapat mengelola presensi pada jadwal yang Anda ampu');
}

async function getScheduleOrFail(scheduleId, db) {
  const schedule = await ScheduleModel.findByIdWithDetails(scheduleId, db);
  if (!schedule) throw ApiError.notFound('Jadwal pelajaran tidak ditemukan');
  return schedule;
}

/**
 * Simpan presensi satu jadwal (satu sesi pelajaran) untuk banyak siswa sekaligus.
 *
 * @param {object} user  req.user
 * @param {{schedule_id:number, date?:string, records:Array}} payload
 */
export async function recordBulk(user, payload) {
  const date = payload.date ?? todayInSchoolTz();

  if (date > todayInSchoolTz()) {
    throw ApiError.unprocessable('Presensi tidak boleh diisi untuk tanggal yang akan datang');
  }

  const result = await withTransaction(async (tx) => {
    const schedule = await getScheduleOrFail(payload.schedule_id, tx);
    assertCanManageSchedule(user, schedule.teacher_user_id);

    // Tanggal harus sesuai hari jadwal (jadwal Senin tidak bisa diisi hari Selasa)
    if (isoDayOfWeek(date) !== schedule.day_of_week) {
      throw ApiError.unprocessable(
        `Jadwal ini berlangsung setiap hari ${DAY_NAMES[schedule.day_of_week]}, ` +
          `sedangkan ${date} adalah hari ${DAY_NAMES[isoDayOfWeek(date)]}`,
      );
    }

    // Semua siswa harus anggota kelas pada jadwal tersebut
    const studentIds = payload.records.map((r) => r.student_id);
    const invalidIds = await StudentModel.findIdsNotInClass(studentIds, schedule.class_id, tx);
    if (invalidIds.length) {
      throw ApiError.unprocessable(
        `Terdapat siswa yang bukan anggota kelas ${schedule.class_name}`,
        { invalid_student_ids: invalidIds },
      );
    }

    const rows = await AttendanceModel.bulkUpsert(
      { scheduleId: schedule.id, date, recordedBy: user.id, records: payload.records },
      tx,
    );
    return { schedule, rows };
  });

  // ⚠️ Trigger WA dipanggil SETELAH transaksi COMMIT.
  // Jika dipanggil di dalam transaksi lalu terjadi rollback, orang tua sudah
  // terlanjur menerima pesan untuk data yang tidak pernah tersimpan.
  const toNotify = result.rows
    .filter((r) => AttendanceModel.NOTIFIABLE_STATUSES.includes(r.status) && !r.parent_notified_at)
    .map((r) => r.id);
  dispatchAbsenceNotifications(toNotify);

  // Rekap jumlah per status untuk ditampilkan di frontend
  const summary = result.rows.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});

  return {
    schedule: {
      id: result.schedule.id,
      class_name: result.schedule.class_name,
      subject_name: result.schedule.subject_name,
    },
    date,
    total: result.rows.length,
    created: result.rows.filter((r) => r.is_new).length,
    updated: result.rows.filter((r) => !r.is_new).length,
    summary,
    whatsapp_notifications_queued: toNotify.length,
    records: result.rows.map(({ is_new: _isNew, ...r }) => r),
  };
}

/** Ambil lembar presensi satu jadwal pada tanggal tertentu. */
export async function getBySchedule(user, { schedule_id: scheduleId, date }) {
  const schedule = await getScheduleOrFail(scheduleId);
  assertCanManageSchedule(user, schedule.teacher_user_id);

  const items = await AttendanceModel.findByScheduleAndDate(schedule.id, schedule.class_id, date);
  return {
    schedule: {
      id: schedule.id,
      class_name: schedule.class_name,
      subject_name: schedule.subject_name,
      teacher_name: schedule.teacher_name,
      start_time: schedule.start_time,
      end_time: schedule.end_time,
    },
    date,
    recorded: items.filter((i) => i.status).length,
    total_students: items.length,
    items,
  };
}

/** Koreksi satu data presensi (mis. siswa ternyata datang terlambat). */
export async function updateOne(user, attendanceId, { status, note }) {
  const existing = await AttendanceModel.findById(attendanceId);
  if (!existing) throw ApiError.notFound('Data presensi tidak ditemukan');
  assertCanManageSchedule(user, existing.teacher_user_id);

  const updated = await AttendanceModel.updateById(attendanceId, { status, note, recordedBy: user.id });

  if (AttendanceModel.NOTIFIABLE_STATUSES.includes(updated.status) && !updated.parent_notified_at) {
    dispatchAbsenceNotifications([updated.id]);
  }
  return updated;
}

/**
 * Riwayat presensi siswa.
 * Siswa: hanya miliknya. Orang tua: hanya anaknya. Guru & admin: semua.
 */
export async function getStudentHistory(user, studentId, { from, to }) {
  const student = await StudentModel.findById(studentId);
  if (!student) throw ApiError.notFound('Siswa tidak ditemukan');

  if (user.role === 'siswa' && student.user_id !== user.id) throw ApiError.forbidden();
  if (user.role === 'orang_tua' && !(await StudentModel.isChildOfParentUser(studentId, user.id))) {
    throw ApiError.forbidden();
  }

  const history = await AttendanceModel.findStudentHistory(studentId, { from, to });
  return { student: { id: student.id, nis: student.nis, name: student.name }, from, to, ...history };
}
