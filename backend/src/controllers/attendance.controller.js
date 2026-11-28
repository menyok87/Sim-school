/**
 * Attendance Controller
 *
 * Tugas controller HANYA:
 *  1. Mengambil input yang sudah tervalidasi (req.validated) & user (req.user)
 *  2. Memanggil service
 *  3. Mengirim response dengan format seragam
 *
 * Tidak ada try/catch: Express 5 otomatis meneruskan error dari fungsi async
 * ke error middleware terpusat.
 */
import * as AttendanceService from '../services/attendance.service.js';
import { sendSuccess } from '../utils/response.js';

/** POST /api/v1/attendances/bulk — guru mengisi presensi satu sesi pelajaran */
export async function recordBulk(req, res) {
  const data = await AttendanceService.recordBulk(req.user, req.validated.body);
  const notif = data.whatsapp_notifications_queued;
  return sendSuccess(res, {
    status: data.created > 0 ? 201 : 200,
    message: `Presensi ${data.total} siswa berhasil disimpan` +
      (notif ? `. ${notif} notifikasi WhatsApp sedang dikirim ke orang tua.` : ''),
    data,
  });
}

/** GET /api/v1/attendances?schedule_id=&date= — lembar presensi per jadwal */
export async function getBySchedule(req, res) {
  const data = await AttendanceService.getBySchedule(req.user, req.validated.query);
  return sendSuccess(res, { message: 'Data presensi berhasil diambil', data });
}

/** PATCH /api/v1/attendances/:id — koreksi satu presensi */
export async function updateOne(req, res) {
  const data = await AttendanceService.updateOne(req.user, req.validated.params.id, req.validated.body);
  return sendSuccess(res, { message: 'Presensi berhasil diperbarui', data });
}

/** GET /api/v1/attendances/students/:studentId — riwayat & rekap presensi siswa */
export async function getStudentHistory(req, res) {
  const data = await AttendanceService.getStudentHistory(
    req.user, req.validated.params.studentId, req.validated.query,
  );
  return sendSuccess(res, { message: 'Riwayat presensi berhasil diambil', data });
}
