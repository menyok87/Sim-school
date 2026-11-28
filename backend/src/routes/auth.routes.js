/**
 * Routes: Autentikasi
 * Base path: /api/v1/auth
 */
import { Router } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as AuthController from '../controllers/auth.controller.js';
import { loginBody, refreshBody, changePasswordBody, sessionIdParams } from '../validators/auth.validator.js';

const router = Router();

const limitResponse = (message) => ({ success: false, code: 'RATE_LIMITED', message });

/**
 * Rate limit login per kombinasi IP + identifier.
 * Lapis pertama melawan brute force; lapis kedua adalah penguncian akun di service.
 * (Untuk deployment multi-instance, gunakan store Redis agar hitungan dibagi bersama.)
 */
const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.identifier ?? '').toLowerCase()}`,
  message: limitResponse('Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.'),
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitResponse('Terlalu banyak permintaan. Silakan coba lagi nanti.'),
});

// --- Publik (tanpa access token) ---------------------------------------------
router.post('/login', loginLimiter, validate({ body: loginBody }), AuthController.login);
router.post('/refresh', refreshLimiter, validate({ body: refreshBody }), AuthController.refresh);
// Logout hanya butuh refresh token: tetap bisa logout walau access token sudah kedaluwarsa
router.post('/logout', validate({ body: refreshBody }), AuthController.logout);

// --- Butuh login -------------------------------------------------------------
router.get('/me', authenticate, AuthController.me);
router.post('/logout-all', authenticate, AuthController.logoutAll);
router.get('/sessions', authenticate, AuthController.listSessions);
router.delete('/sessions/:sessionId', authenticate, validate({ params: sessionIdParams }), AuthController.revokeSession);
router.patch('/password', authenticate, validate({ body: changePasswordBody }), AuthController.changePassword);

export default router;
