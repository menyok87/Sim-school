/**
 * Registry semua route modul. Tambahkan modul baru di sini.
 */
import { Router } from 'express';
import authRoutes from './auth.routes.js';
import attendanceRoutes from './attendance.routes.js';
import scheduleRoutes from './schedule.routes.js';
import attendanceSessionRoutes from './attendanceSession.routes.js';
import { invoiceRouter, paymentRouter } from './payment.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/attendances', attendanceRoutes);
router.use('/schedules', scheduleRoutes);
router.use('/attendance-sessions', attendanceSessionRoutes);
router.use('/invoices', invoiceRouter);
router.use('/payments', paymentRouter);
// router.use('/users', userRoutes);
// router.use('/classes', classRoutes);
// router.use('/grades', gradeRoutes);

export default router;
