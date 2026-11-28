/**
 * Skema validasi request modul auth.
 */
import { z } from 'zod';

const identifier = z.string({ error: 'Username atau email wajib diisi' })
  .trim().min(1, 'Username atau email wajib diisi').max(150);

// Password login: jangan validasi kekuatan di sini (akun lama mungkin punya
// password yang tidak memenuhi aturan baru) — cukup batasi panjang.
const loginPassword = z.string({ error: 'Password wajib diisi' })
  .min(1, 'Password wajib diisi').max(200, 'Password terlalu panjang');

// bcrypt hanya membaca 72 BYTE pertama; batasi supaya tidak ada bagian password yang diabaikan diam-diam
const strongPassword = z.string({ error: 'Password baru wajib diisi' })
  .min(8, 'Password minimal 8 karakter')
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Password maksimal 72 byte')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Password harus mengandung huruf dan angka');

const refreshToken = z.string({ error: 'refresh_token wajib diisi' }).trim().min(20, 'refresh_token tidak valid').max(200);

export const loginBody = z.object({
  identifier,
  password: loginPassword,
  device_name: z.string().trim().max(100).optional(), // mis. "Android - Samsung A54" / "Chrome Windows"
});

export const refreshBody = z.object({ refresh_token: refreshToken });

export const changePasswordBody = z.object({
  current_password: loginPassword,
  new_password: strongPassword,
});

export const sessionIdParams = z.object({ sessionId: z.uuid('sessionId tidak valid') });
