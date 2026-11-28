/**
 * Auth Controller — urusan HTTP untuk login, refresh, logout, profil & sesi.
 */
import * as AuthService from '../services/auth.service.js';
import { sendSuccess } from '../utils/response.js';

/** Informasi perangkat untuk dicatat pada sesi (audit & halaman "Perangkat"). */
const requestContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

/** POST /api/v1/auth/login */
export async function login(req, res) {
  const data = await AuthService.login(req.validated.body, requestContext(req));
  return sendSuccess(res, { message: `Selamat datang, ${data.user.name}`, data });
}

/** POST /api/v1/auth/refresh */
export async function refresh(req, res) {
  const data = await AuthService.refresh(req.validated.body, requestContext(req));
  return sendSuccess(res, { message: 'Token diperbarui', data });
}

/** POST /api/v1/auth/logout — logout perangkat ini */
export async function logout(req, res) {
  await AuthService.logout(req.validated.body);
  return sendSuccess(res, { message: 'Berhasil logout' });
}

/** POST /api/v1/auth/logout-all — logout dari semua perangkat */
export async function logoutAll(req, res) {
  const revoked = await AuthService.logoutAll(req.user);
  return sendSuccess(res, { message: 'Berhasil logout dari semua perangkat', data: { revoked_sessions: revoked } });
}

/** GET /api/v1/auth/me */
export async function me(req, res) {
  const data = await AuthService.getMe(req.user);
  return sendSuccess(res, { message: 'Profil pengguna', data });
}

/** GET /api/v1/auth/sessions */
export async function listSessions(req, res) {
  const data = await AuthService.listSessions(req.user);
  return sendSuccess(res, { message: 'Daftar sesi aktif', data });
}

/** DELETE /api/v1/auth/sessions/:sessionId */
export async function revokeSession(req, res) {
  await AuthService.revokeSession(req.user, req.validated.params.sessionId);
  return sendSuccess(res, { message: 'Sesi berhasil diakhiri' });
}

/** PATCH /api/v1/auth/password */
export async function changePassword(req, res) {
  const data = await AuthService.changePassword(req.user, req.validated.body, requestContext(req));
  return sendSuccess(res, { message: 'Password berhasil diganti. Perangkat lain telah di-logout.', data });
}
