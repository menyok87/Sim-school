/**
 * Check-in Controller — sesi QR (guru) & presensi mandiri (siswa).
 */
import * as CheckInService from '../services/checkIn.service.js';
import { sendSuccess } from '../utils/response.js';

/** POST /api/v1/attendance-sessions */
export async function openSession(req, res) {
  const data = await CheckInService.openSession(req.user, req.validated.body);
  return sendSuccess(res, { status: 201, message: 'Sesi presensi QR dibuka', data });
}

/** GET /api/v1/attendance-sessions/:id/qr */
export async function getQr(req, res) {
  // Token berubah tiap beberapa detik: jangan pernah di-cache
  res.set('Cache-Control', 'no-store');
  const data = await CheckInService.getQr(req.user, req.validated.params.id);
  return sendSuccess(res, { message: 'QR presensi', data });
}

/** POST /api/v1/attendance-sessions/:id/close */
export async function closeSession(req, res) {
  const data = await CheckInService.closeSession(req.user, req.validated.params.id);
  return sendSuccess(res, { message: 'Sesi presensi QR ditutup', data });
}

/** POST /api/v1/attendances/check-in */
export async function checkIn(req, res) {
  const data = await CheckInService.checkIn(req.user, req.validated.body);
  const label = data.status === 'hadir' ? 'Hadir' : 'Terlambat';
  return sendSuccess(res, { status: 201, message: `Presensi berhasil: ${label}`, data });
}
