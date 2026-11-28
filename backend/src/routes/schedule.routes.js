/**
 * Routes: Jadwal
 * Base path: /api/v1/schedules
 * (CRUD jadwal oleh admin menyusul; saat ini hanya daftar per tanggal.)
 */
import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/role.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as ScheduleController from '../controllers/schedule.controller.js';
import { listSchedulesQuery } from '../validators/schedule.validator.js';

const router = Router();

router.get(
  '/',
  authenticate,
  authorize('admin', 'guru'),
  validate({ query: listSchedulesQuery }),
  ScheduleController.listByDate,
);

export default router;
