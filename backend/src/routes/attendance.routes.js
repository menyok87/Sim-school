/**
 * Routes: Manajemen Presensi Harian
 * Base path: /api/v1/attendances
 *
 * Urutan middleware per route:
 *   authenticate -> authorize(role) -> validate(schema) -> controller
 */
import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/role.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as AttendanceController from '../controllers/attendance.controller.js';
import * as CheckInController from '../controllers/checkIn.controller.js';
import { checkInBody } from '../validators/checkIn.validator.js';
import {
  bulkAttendanceBody,
  listAttendanceQuery,
  attendanceIdParams,
  updateAttendanceBody,
  studentIdParams,
  studentHistoryQuery,
} from '../validators/attendance.validator.js';

const router = Router();

// Semua endpoint presensi wajib login
router.use(authenticate);

router.post(
  '/bulk',
  authorize('admin', 'guru'),
  validate({ body: bulkAttendanceBody }),
  AttendanceController.recordBulk,
);

// Presensi mandiri siswa: scan QR guru + lokasi GPS
router.post(
  '/check-in',
  authorize('siswa'),
  validate({ body: checkInBody }),
  CheckInController.checkIn,
);

router.get(
  '/',
  authorize('admin', 'guru'),
  validate({ query: listAttendanceQuery }),
  AttendanceController.getBySchedule,
);

router.get(
  '/students/:studentId',
  authorize('admin', 'guru', 'siswa', 'orang_tua'),
  validate({ params: studentIdParams, query: studentHistoryQuery }),
  AttendanceController.getStudentHistory,
);

router.patch(
  '/:id',
  authorize('admin', 'guru'),
  validate({ params: attendanceIdParams, body: updateAttendanceBody }),
  AttendanceController.updateOne,
);

export default router;
