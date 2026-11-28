/**
 * Hash & verifikasi password dengan bcrypt.
 * bcryptjs (pure JS) dipilih agar tidak butuh kompilasi native di server/CI.
 */
import bcrypt from 'bcryptjs';
import env from '../config/env.js';

export const hashPassword = (plain) => bcrypt.hash(plain, env.BCRYPT_ROUNDS);

export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

/**
 * Hash palsu untuk mencegah "user enumeration" lewat perbedaan waktu respons:
 * saat username tidak ditemukan, tetap jalankan bcrypt.compare dengan hash ini
 * sehingga waktunya sama dengan user yang ada tetapi password salah.
 */
export const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', env.BCRYPT_ROUNDS);
