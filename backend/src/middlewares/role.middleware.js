/**
 * Middleware otorisasi berbasis role (RBAC).
 *
 *   router.post('/', authenticate, authorize('admin', 'guru'), handler)
 *
 * Catatan: ini hanya pengecekan level role. Pengecekan level data
 * (mis. guru hanya boleh mengisi presensi kelas yang ia ajar) dilakukan
 * di service karena butuh query ke database.
 */
import ApiError from '../utils/ApiError.js';

export const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!allowedRoles.includes(req.user.role)) return next(ApiError.forbidden());
  return next();
};
