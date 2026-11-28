/**
 * Registry semua route modul. Tambahkan modul baru di sini.
 */
import { Router } from 'express';
import authRoutes from './auth.routes.js';
import attendanceRoutes from './attendance.routes.js';
import scheduleRoutes from './schedule.routes.js';
import attendanceSessionRoutes from './attendanceSession.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/attendances', attendanceRoutes);
router.use('/schedules', scheduleRoutes);
router.use('/attendance-sessions', attendanceSessionRoutes);
// router.use('/users', userRoutes);
// router.use('/classes', classRoutes);
// router.use('/grades', gradeRoutes);
// router.use('/invoices', invoiceRoutes);
// router.use('/payments', paymentRoutes);   // termasuk webhook payment gateway

export default router;
