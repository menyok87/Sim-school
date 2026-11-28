/**
 * Middleware autentikasi JWT.
 * Header: Authorization: Bearer <token>
 * Payload token: { sub: <user_id>, role: 'admin'|'guru'|'siswa'|'orang_tua', name }
 *
 * Hasil verifikasi disimpan di req.user = { id, role, name }.
 */
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

export function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(ApiError.unauthorized());
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    req.user = { id: Number(payload.sub), role: payload.role, name: payload.name };
    return next();
  } catch (err) {
    const msg = err.name === 'TokenExpiredError'
      ? 'Sesi Anda telah berakhir, silakan login kembali'
      : 'Token tidak valid';
    return next(ApiError.unauthorized(msg));
  }
}
