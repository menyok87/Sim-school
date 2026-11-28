/**
 * Routes: Sesi presensi QR (guru/admin)
 * Base path: /api/v1/attendance-sessions
 */
import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/role.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as CheckInController from '../controllers/checkIn.controller.js';
import { openSessionBody, sessionIdParams } from '../validators/checkIn.validator.js';

const router = Router();

router.use(authenticate, authorize('admin', 'guru'));

router.post('/', validate({ body: openSessionBody }), CheckInController.openSession);
router.get('/:id/qr', validate({ params: sessionIdParams }), CheckInController.getQr);
router.post('/:id/close', validate({ params: sessionIdParams }), CheckInController.closeSession);

export default router;
