/**
 * Helper token autentikasi.
 *
 * - Access token : JWT HS256 berumur pendek (default 15 menit), dikirim di header
 *                  Authorization. Stateless, tidak disimpan di database.
 * - Refresh token: string acak 384-bit (BUKAN JWT). Hanya hash SHA-256-nya yang
 *                  disimpan di database, sehingga bisa dicabut kapan saja.
 */
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';

const ALGORITHM = 'HS256';

/** @param {{id:number, role:string, name:string}} user */
export function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user.id), role: user.role, name: user.name, type: 'access' },
    env.JWT_SECRET,
    { algorithm: ALGORITHM, expiresIn: env.JWT_ACCESS_EXPIRES_IN, issuer: env.JWT_ISSUER },
  );
}

/**
 * Verifikasi access token. Algoritma dikunci eksplisit untuk mencegah
 * serangan "alg: none" / algorithm confusion.
 * @throws {jwt.JsonWebTokenError|jwt.TokenExpiredError}
 */
export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM], issuer: env.JWT_ISSUER });
  if (payload.type !== 'access') throw new jwt.JsonWebTokenError('Jenis token salah');
  return payload;
}

/** Sisa umur access token dalam detik (dikirim ke client sebagai expires_in). */
export function accessTokenTtlSeconds(token) {
  const { exp } = jwt.decode(token);
  return exp - Math.floor(Date.now() / 1000);
}

export const generateRefreshToken = () => crypto.randomBytes(48).toString('base64url');

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export const refreshTokenExpiry = () => new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
