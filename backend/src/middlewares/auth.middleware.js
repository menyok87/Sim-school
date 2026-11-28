/**
 * Middleware autentikasi JWT.
 * Header: Authorization: Bearer <access_token>
 *
 * Hasil verifikasi disimpan di req.user = { id, role, name }.
 *
 * Catatan: access token bersifat stateless (tidak dicek ke database) demi
 * performa. Karena umurnya pendek (15 menit), akun yang dinonaktifkan atau
 * logout paksa akan kehilangan akses paling lambat saat token berikutnya
 * di-refresh (refresh token selalu dicek ke database).
 */
import ApiError from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/token.js';

export function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(ApiError.unauthorized());
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: Number(payload.sub), role: payload.role, name: payload.name };
    return next();
  } catch (err) {
    // Kode TOKEN_EXPIRED dipakai frontend untuk memicu refresh otomatis
    if (err.name === 'TokenExpiredError') {
      return next(ApiError.unauthorized('Sesi Anda telah berakhir, silakan login kembali', 'TOKEN_EXPIRED'));
    }
    return next(ApiError.unauthorized('Token tidak valid'));
  }
}
