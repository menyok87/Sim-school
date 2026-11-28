/**
 * Registry semua route modul. Tambahkan modul baru di sini.
 */
import { Router } from 'express';
import attendanceRoutes from './attendance.routes.js';

const router = Router();

router.use('/attendances', attendanceRoutes);
// router.use('/auth', authRoutes);
// router.use('/users', userRoutes);
// router.use('/classes', classRoutes);
// router.use('/schedules', scheduleRoutes);
// router.use('/grades', gradeRoutes);
// router.use('/invoices', invoiceRoutes);
// router.use('/payments', paymentRoutes);   // termasuk webhook payment gateway

export default router;
