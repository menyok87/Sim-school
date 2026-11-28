import * as ScheduleService from '../services/schedule.service.js';
import { sendSuccess } from '../utils/response.js';

/** GET /api/v1/schedules?date= — jadwal pada tanggal tsb + progres presensi */
export async function listByDate(req, res) {
  const data = await ScheduleService.listByDate(req.user, req.validated.query);
  return sendSuccess(res, { message: 'Daftar jadwal', data });
}
