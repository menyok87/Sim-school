import { z } from 'zod';

// GET /schedules?date=YYYY-MM-DD (default: hari ini WIB, diisi di service)
export const listSchedulesQuery = z.object({
  date: z.iso.date({ error: 'Format tanggal harus YYYY-MM-DD' }).optional(),
});
