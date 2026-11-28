/**
 * Schedule Service — saat ini: daftar jadwal per tanggal untuk layar "Isi Presensi".
 */
import { isoDayOfWeek, todayInSchoolTz } from '../utils/date.js';
import * as ScheduleModel from '../models/schedule.model.js';

/**
 * Guru hanya melihat jadwal yang ia ampu; admin melihat semua jadwal di hari itu.
 */
export async function listByDate(user, { date }) {
  const day = date ?? todayInSchoolTz();
  const items = await ScheduleModel.findByDay({
    date: day,
    dayOfWeek: isoDayOfWeek(day),
    teacherUserId: user.role === 'admin' ? null : user.id,
  });
  return { date: day, day_of_week: isoDayOfWeek(day), items };
}
