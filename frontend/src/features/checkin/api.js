import { api } from '../../lib/api';

const unwrap = (res) => res.data.data;

/** Guru: buka (atau buka kembali) sesi QR untuk jadwal hari ini */
export const openSession = async (scheduleId) => unwrap(await api.post('/attendance-sessions', { schedule_id: scheduleId }));

/** Guru: token QR terkini + jumlah siswa yang sudah scan */
export const fetchQr = async (sessionId) => unwrap(await api.get(`/attendance-sessions/${sessionId}/qr`));

export const closeSession = async (sessionId) => unwrap(await api.post(`/attendance-sessions/${sessionId}/close`));

/** Siswa: kirim hasil scan + lokasi; mengembalikan body lengkap (pesan + data) */
export const checkIn = async (payload) => (await api.post('/attendances/check-in', payload)).data;
