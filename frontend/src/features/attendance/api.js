import { api } from '../../lib/api';

const unwrap = (res) => res.data.data;

export const attendanceKeys = {
  schedules: (date) => ['schedules', date],
  sheet: (scheduleId, date) => ['attendance', 'sheet', Number(scheduleId), date],
  history: (studentId, from, to) => ['attendance', 'history', Number(studentId), from, to],
};

/** Jadwal guru (admin: semua) pada tanggal tsb + progres presensi */
export const fetchSchedules = async (date) => unwrap(await api.get('/schedules', { params: { date } }));

/** Lembar presensi satu jadwal (siswa yang belum diabsen status = null) */
export const fetchSheet = async (scheduleId, date) => unwrap(
  await api.get('/attendances', { params: { schedule_id: scheduleId, date } }),
);

/** Simpan presensi; mengembalikan seluruh body agar pesan server (jumlah WA) bisa ditampilkan */
export const submitAttendance = async (payload) => (await api.post('/attendances/bulk', payload)).data;

export const fetchStudentHistory = async (studentId, { from, to }) => unwrap(
  await api.get(`/attendances/students/${studentId}`, { params: { from, to } }),
);
