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
  JWT_EXPIRES_IN: z.string().default('1d'),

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

if (env.WHACENTER_ENABLED && !env.WHACENTER_DEVICE_ID) {
  console.error('❌ WHACENTER_ENABLED=true tetapi WHACENTER_DEVICE_ID kosong.');
  process.exit(1);
}

export default Object.freeze({
  ...env,
  isProduction: env.NODE_ENV === 'production',
  corsOrigins: env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
});
