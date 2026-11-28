/**
 * Skema validasi request untuk modul presensi (Zod).
 * Pesan error dalam Bahasa Indonesia agar bisa langsung ditampilkan di UI.
 */
import { z } from 'zod';
import { todayInSchoolTz } from '../utils/date.js';

export const ATTENDANCE_STATUSES = ['hadir', 'sakit', 'izin', 'alpa', 'bolos', 'terlambat'];

const id = (label) => z.coerce.number({ error: `${label} harus berupa angka` })
  .int(`${label} harus bilangan bulat`)
  .positive(`${label} tidak valid`);

// Tanggal format YYYY-MM-DD yang benar-benar ada di kalender (menolak 2026-02-30)
const dateStr = z.iso.date({ error: 'Format tanggal harus YYYY-MM-DD' });

const status = z.enum(ATTENDANCE_STATUSES, {
  error: `Status harus salah satu dari: ${ATTENDANCE_STATUSES.join(', ')}`,
});

const note = z.string().trim().max(255, 'Catatan maksimal 255 karakter').optional().nullable();

// POST /attendances/bulk
export const bulkAttendanceBody = z.object({
  schedule_id: id('schedule_id'),
  date: dateStr.optional(), // default: hari ini (WIB), diisi di service
  records: z
    .array(z.object({ student_id: id('student_id'), status, note }))
    .min(1, 'Minimal satu data presensi')
    .max(100, 'Maksimal 100 siswa per request')
    .refine(
      (recs) => new Set(recs.map((r) => r.student_id)).size === recs.length,
      'Terdapat student_id yang duplikat dalam records',
    ),
});

// GET /attendances?schedule_id=1&date=2026-11-30
export const listAttendanceQuery = z.object({
  schedule_id: id('schedule_id'),
  date: dateStr,
});

// PATCH /attendances/:id
export const attendanceIdParams = z.object({ id: id('id') });
export const updateAttendanceBody = z.object({ status, note });

// GET /attendances/students/:studentId?from=&to=
export const studentIdParams = z.object({ studentId: id('studentId') });
export const studentHistoryQuery = z
  .object({ from: dateStr.optional(), to: dateStr.optional() })
  .transform(({ from, to }) => {
    const today = todayInSchoolTz(); // WIB, bukan UTC
    return { from: from ?? `${today.slice(0, 8)}01`, to: to ?? today }; // default: bulan berjalan
  })
  .refine(({ from, to }) => from <= to, { message: '"from" tidak boleh setelah "to"', path: ['from'] });
