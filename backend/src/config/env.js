/**
 * Konfigurasi environment terpusat.
 *
 * Semua variabel .env divalidasi SEKALI saat aplikasi start (fail-fast).
 * Jika ada yang salah/kurang, proses langsung berhenti dengan pesan jelas,
 * daripada error misterius di tengah request.
 */
import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_NAME: z.string().default('SIM Sekolah'),
  SCHOOL_NAME: z.string().default('Sekolah'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET minimal 32 karakter'),
  JWT_ISSUER: z.string().default('sim-sekolah-api'),
  // Access token sengaja berumur pendek; sesi panjang dijaga oleh refresh token
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().positive().default(15),

  // Presensi mandiri (scan QR + GPS)
  QR_ROTATE_SECONDS: z.coerce.number().int().min(10).max(300).default(30),
  CHECKIN_OPEN_BEFORE_MINUTES: z.coerce.number().int().min(0).max(120).default(15),
  CHECKIN_LATE_MINUTES: z.coerce.number().int().min(0).max(120).default(10),
  CHECKIN_MAX_ACCURACY_M: z.coerce.number().int().min(10).max(1000).default(150),

  // Pembayaran (payment gateway)
  //  mock     : simulasi lokal tanpa akun gateway (development/testing)
  //  midtrans : Midtrans Core API (QRIS)
  PAYMENT_PROVIDER: z.enum(['mock', 'midtrans']).default('mock'),
  QRIS_EXPIRY_MINUTES: z.coerce.number().int().min(5).max(1440).default(15),
  MIDTRANS_SERVER_KEY: z.string().default(''),
  MIDTRANS_IS_PRODUCTION: bool.default(false),
  MIDTRANS_API_URL: z.string().default(''), // opsional: override base URL (mis. untuk testing)

  WHACENTER_ENABLED: bool.default(false),
  WHACENTER_API_URL: z.url().default('https://app.whacenter.com/api/send'),
  WHACENTER_DEVICE_ID: z.string().default(''),
  WHACENTER_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Konfigurasi .env tidak valid:');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;

if (env.PAYMENT_PROVIDER === 'midtrans' && !env.MIDTRANS_SERVER_KEY) {
  console.error('❌ PAYMENT_PROVIDER=midtrans tetapi MIDTRANS_SERVER_KEY kosong.');
  process.exit(1);
}
if (env.PAYMENT_PROVIDER === 'mock' && env.NODE_ENV === 'production') {
  console.error('❌ PAYMENT_PROVIDER=mock tidak boleh dipakai di production.');
  process.exit(1);
}

if (env.WHACENTER_ENABLED && !env.WHACENTER_DEVICE_ID) {
  console.error('❌ WHACENTER_ENABLED=true tetapi WHACENTER_DEVICE_ID kosong.');
  process.exit(1);
}

export default Object.freeze({
  ...env,
  isProduction: env.NODE_ENV === 'production',
  corsOrigins: env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
});
