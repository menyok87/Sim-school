/**
 * Auth Service — login, refresh token, logout, profil, ganti password.
 *
 * Desain sesi:
 *  - Access token (JWT, 15 menit) dipakai di setiap request API.
 *  - Refresh token (acak, 30 hari) dipakai HANYA untuk meminta access token baru.
 *    Setiap kali dipakai, refresh token DIROTASI (yang lama dicabut, diganti baru).
 *  - Jika refresh token lama yang sudah dirotasi dipakai lagi, berarti token itu
 *    kemungkinan dicuri -> seluruh sesi (family) dicabut, pemilik asli harus login ulang.
 *
 * Kenapa refresh token dikirim di body (bukan cookie httpOnly)?
 *  Aplikasi Android (Capacitor) berjalan dari origin capacitor://localhost /
 *  http://localhost sehingga cookie lintas origin tidak andal. Client menyimpan
 *  token di @capacitor/preferences (native) — lihat frontend/src/lib/storage.js.
 */
import env from '../config/env.js';
import logger from '../utils/logger.js';
import ApiError from '../utils/ApiError.js';
import { withTransaction } from '../config/database.js';
import { hashPassword, verifyPassword, DUMMY_HASH } from '../utils/password.js';
import {
  signAccessToken, accessTokenTtlSeconds, generateRefreshToken, hashToken, refreshTokenExpiry,
} from '../utils/token.js';
import * as UserModel from '../models/user.model.js';
import * as RefreshTokenModel from '../models/refreshToken.model.js';

const INVALID_CREDENTIALS = 'Username/email atau password salah';
const INVALID_SESSION = 'Sesi tidak valid atau sudah berakhir, silakan login kembali';

const minutesUntil = (date) => Math.max(1, Math.ceil((new Date(date) - Date.now()) / 60_000));

/**
 * Terbitkan pasangan access + refresh token.
 * @param {object} user
 * @param {object} ctx  { deviceName, ipAddress, userAgent, familyId? }
 * @param {object} db   client transaksi (opsional)
 */
async function issueTokens(user, ctx, db) {
  const refreshToken = generateRefreshToken();
  const saved = await RefreshTokenModel.create({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    familyId: ctx.familyId,
    deviceName: ctx.deviceName,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    expiresAt: refreshTokenExpiry(),
  }, db);

  const accessToken = signAccessToken(user);
  return {
    tokens: {
      token_type: 'Bearer',
      access_token: accessToken,
      expires_in: accessTokenTtlSeconds(accessToken),
      refresh_token: refreshToken,
      refresh_expires_in: env.REFRESH_TOKEN_TTL_DAYS * 86_400,
      session_id: saved.family_id, // id sesi perangkat ini (untuk menandai "Perangkat ini" di UI)
    },
    refreshTokenId: saved.id,
    familyId: saved.family_id,
  };
}

/** Data user + profil role, bentuk yang sama untuk /login, /refresh dan /me. */
async function buildUserPayload(user, db) {
  const profile = await UserModel.findRoleProfile(user, db);
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    username: user.username,
    email: user.email ?? null,
    phone: user.phone ?? null,
    avatar_url: user.avatar_url ?? null,
    profile,
  };
}

/**
 * Login dengan username atau email.
 * Urutan pengecekan sengaja disusun agar tidak membocorkan info:
 *  1. user tidak ada        -> tetap jalankan bcrypt (waktu respons sama), 401 generik
 *  2. akun sedang terkunci  -> 423, password TIDAK dicek (cegah brute force lanjutan)
 *  3. password salah        -> hitung gagal, mungkin kunci akun, 401 generik
 *  4. akun nonaktif         -> 403 (hanya diberitahu jika password benar)
 */
export async function login({ identifier, password, device_name: deviceName }, reqCtx) {
  const user = await UserModel.findByIdentifierForLogin(identifier);

  if (!user) {
    await verifyPassword(password, DUMMY_HASH);
    throw ApiError.unauthorized(INVALID_CREDENTIALS, 'INVALID_CREDENTIALS');
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw new ApiError(
      423,
      `Akun terkunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam ${minutesUntil(user.locked_until)} menit.`,
      undefined,
      'ACCOUNT_LOCKED',
    );
  }

  const passwordOk = await verifyPassword(password, user.password_hash);
  if (!passwordOk) {
    const state = await UserModel.recordFailedLogin(user.id, env.LOGIN_MAX_ATTEMPTS, env.LOGIN_LOCK_MINUTES);
    logger.warn('Login gagal', { userId: user.id, attempts: state.failed_login_attempts, ip: reqCtx.ipAddress });

    if (state.locked_until) {
      throw new ApiError(
        423,
        `Terlalu banyak percobaan gagal. Akun dikunci selama ${env.LOGIN_LOCK_MINUTES} menit.`,
        undefined,
        'ACCOUNT_LOCKED',
      );
    }
    const remaining = env.LOGIN_MAX_ATTEMPTS - state.failed_login_attempts;
    throw new ApiError(
      401,
      remaining <= 2 ? `${INVALID_CREDENTIALS}. Sisa percobaan: ${remaining}.` : INVALID_CREDENTIALS,
      undefined,
      'INVALID_CREDENTIALS',
    );
  }

  if (!user.is_active) {
    throw new ApiError(403, 'Akun Anda dinonaktifkan. Silakan hubungi admin sekolah.', undefined, 'ACCOUNT_DISABLED');
  }

  return withTransaction(async (tx) => {
    await UserModel.recordSuccessfulLogin(user.id, tx);
    const { tokens } = await issueTokens(user, { ...reqCtx, deviceName }, tx);
    const fullUser = await UserModel.findById(user.id, tx);
    logger.info('Login berhasil', { userId: user.id, role: user.role, ip: reqCtx.ipAddress });
    return { ...tokens, user: await buildUserPayload(fullUser, tx) };
  });
}

/**
 * Tukar refresh token dengan pasangan token baru (rotasi).
 */
export async function refresh({ refresh_token: refreshToken }, reqCtx) {
  const tokenHash = hashToken(refreshToken);

  const result = await withTransaction(async (tx) => {
    const current = await RefreshTokenModel.consume(tokenHash, tx);

    if (!current) return { reuse: await RefreshTokenModel.findByHash(tokenHash, tx) };

    const user = await UserModel.findById(current.user_id, tx);
    if (!user || !user.is_active) {
      await RefreshTokenModel.revokeFamily(current.family_id, tx);
      return { invalid: true };
    }

    const issued = await issueTokens(
      user,
      { ...reqCtx, familyId: current.family_id, deviceName: current.device_name },
      tx,
    );
    await RefreshTokenModel.setReplacedBy(current.id, issued.refreshTokenId, tx);
    return { data: { ...issued.tokens, user: await buildUserPayload(user, tx) } };
  });

  if (result.data) return result.data;

  // Token sudah pernah dirotasi tapi dipakai lagi -> indikasi pencurian.
  // Dilakukan DI LUAR transaksi di atas agar pencabutan tetap tersimpan.
  const reused = result.reuse;
  if (reused?.revoked_at && reused.replaced_by) {
    const revoked = await RefreshTokenModel.revokeFamily(reused.family_id);
    logger.warn('Refresh token reuse terdeteksi, seluruh sesi dicabut', {
      userId: reused.user_id, familyId: reused.family_id, revoked, ip: reqCtx.ipAddress,
    });
  }
  throw ApiError.unauthorized(INVALID_SESSION, 'SESSION_INVALID');
}

/** Logout perangkat ini. Idempoten: token tidak dikenal tetap dianggap sukses. */
export async function logout({ refresh_token: refreshToken }) {
  await RefreshTokenModel.revokeByHash(hashToken(refreshToken));
}

export async function logoutAll(user) {
  return RefreshTokenModel.revokeAllForUser(user.id);
}

export async function getMe(authUser) {
  const user = await UserModel.findById(authUser.id);
  if (!user || !user.is_active) throw ApiError.unauthorized(INVALID_SESSION, 'SESSION_INVALID');
  return buildUserPayload(user);
}

export async function listSessions(authUser) {
  return RefreshTokenModel.listActiveSessions(authUser.id);
}

export async function revokeSession(authUser, sessionId) {
  const count = await RefreshTokenModel.revokeFamilyOfUser(sessionId, authUser.id);
  if (!count) throw ApiError.notFound('Sesi tidak ditemukan atau sudah berakhir');
}

/**
 * Ganti password. Semua sesi lain dicabut (jika password lama bocor, penyerang
 * ikut ter-logout), lalu perangkat ini diberi token baru agar tetap login.
 */
export async function changePassword(authUser, { current_password: currentPassword, new_password: newPassword }, reqCtx) {
  const hash = await UserModel.findPasswordHash(authUser.id);
  if (!hash) throw ApiError.unauthorized(INVALID_SESSION, 'SESSION_INVALID');

  if (!(await verifyPassword(currentPassword, hash))) {
    throw ApiError.unprocessable('Password saat ini salah', [{ field: 'current_password', message: 'Password saat ini salah' }]);
  }
  if (await verifyPassword(newPassword, hash)) {
    throw ApiError.unprocessable('Password baru harus berbeda dari password lama', [{ field: 'new_password', message: 'Harus berbeda dari password lama' }]);
  }

  const newHash = await hashPassword(newPassword);

  return withTransaction(async (tx) => {
    await UserModel.updatePassword(authUser.id, newHash, tx);
    await RefreshTokenModel.revokeAllForUser(authUser.id, tx);
    const user = await UserModel.findById(authUser.id, tx);
    const { tokens } = await issueTokens(user, reqCtx, tx);
    logger.info('Password diganti, semua sesi lain dicabut', { userId: authUser.id });
    return { ...tokens, user: await buildUserPayload(user, tx) };
  });
}
