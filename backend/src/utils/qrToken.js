/**
 * Token QR presensi yang BERGANTI OTOMATIS (rotating QR).
 *
 * Format: "SIMQR1.<sessionId>.<window>.<signature>"
 *   window    = floor(waktu_unix / QR_ROTATE_SECONDS)  -> berubah tiap 30 detik
 *   signature = HMAC-SHA256(secret, "<sessionId>.<window>") dipotong 128-bit
 *
 * Kenapa?
 *  - Tidak perlu menyimpan token di database: server cukup menghitung ulang HMAC.
 *  - Foto/screenshot QR yang dikirim ke grup WA kedaluwarsa dalam 30–60 detik,
 *    sehingga siswa yang tidak di kelas sulit "titip absen".
 *  - Token periode sebelumnya masih diterima agar siswa yang men-scan tepat saat
 *    QR berganti (atau koneksinya lambat) tidak gagal.
 */
import crypto from 'node:crypto';
import env from '../config/env.js';

const PREFIX = 'SIMQR1';
// Kunci khusus QR diturunkan dari JWT_SECRET agar tidak perlu env tambahan,
// tetapi tetap berbeda dari kunci penandatangan JWT.
const KEY = crypto.createHmac('sha256', env.JWT_SECRET).update('attendance-qr-v1').digest();

const currentWindow = (now = Date.now()) => Math.floor(now / 1000 / env.QR_ROTATE_SECONDS);

const sign = (sessionId, window) => crypto
  .createHmac('sha256', KEY).update(`${sessionId}.${window}`).digest('base64url').slice(0, 22);

/** @returns {{ token: string, rotates_in: number }} rotates_in = detik sampai QR berganti */
export function createQrToken(sessionId, now = Date.now()) {
  const window = currentWindow(now);
  const rotatesIn = (window + 1) * env.QR_ROTATE_SECONDS - Math.floor(now / 1000);
  return { token: `${PREFIX}.${sessionId}.${window}.${sign(sessionId, window)}`, rotates_in: rotatesIn };
}

/**
 * @returns {{ ok: true, sessionId: number } | { ok: false, reason: 'INVALID'|'EXPIRED' }}
 */
export function verifyQrToken(token, now = Date.now()) {
  const parts = String(token ?? '').trim().split('.');
  if (parts.length !== 4 || parts[0] !== PREFIX) return { ok: false, reason: 'INVALID' };

  const [, sid, win, sig] = parts;
  const sessionId = Number(sid);
  const window = Number(win);
  if (!Number.isSafeInteger(sessionId) || !Number.isSafeInteger(window)) return { ok: false, reason: 'INVALID' };

  // Bandingkan signature secara constant-time
  const expected = Buffer.from(sign(sessionId, window));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return { ok: false, reason: 'INVALID' };
  }

  const age = currentWindow(now) - window;
  // Periode ini & sebelumnya diterima; -1 mentolerir selisih jam antar-server (multi-instance)
  if (age < -1 || age > 1) return { ok: false, reason: 'EXPIRED' };
  return { ok: true, sessionId };
}
