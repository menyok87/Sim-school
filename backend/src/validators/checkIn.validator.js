import { z } from 'zod';

const positiveId = (label) => z.coerce.number({ error: `${label} harus berupa angka` }).int().positive(`${label} tidak valid`);

// POST /attendance-sessions
export const openSessionBody = z.object({ schedule_id: positiveId('schedule_id') });

// /attendance-sessions/:id/...
export const sessionIdParams = z.object({ id: positiveId('id') });

// POST /attendances/check-in
export const checkInBody = z.object({
  qr_token: z.string({ error: 'Kode QR wajib diisi' }).trim().min(10, 'Kode QR tidak valid').max(200, 'Kode QR tidak valid'),
  latitude: z.number({ error: 'Lokasi (latitude) wajib dikirim' }).min(-90).max(90),
  longitude: z.number({ error: 'Lokasi (longitude) wajib dikirim' }).min(-180).max(180),
  accuracy: z.number({ error: 'Akurasi lokasi wajib dikirim' }).nonnegative().max(100_000),
});
