/**
 * Entry point: cek koneksi DB, jalankan HTTP server, dan graceful shutdown.
 */
import env from './config/env.js';
import app from './app.js';
import { pool, checkConnection } from './config/database.js';
import logger from './utils/logger.js';
import { deleteStale } from './models/refreshToken.model.js';

async function start() {
  try {
    await checkConnection();
    logger.info('Terhubung ke PostgreSQL');
  } catch (err) {
    logger.error('Gagal terhubung ke database', { error: err.message });
    process.exit(1);
  }

  const server = app.listen(env.PORT, () =>
    logger.info(`${env.APP_NAME} API berjalan`, { port: env.PORT, env: env.NODE_ENV }));

  // Housekeeping berkala: buang refresh token kedaluwarsa/dicabut agar tabel tidak membengkak.
  // (Pada deployment multi-instance, pindahkan ke satu cron job terpisah.)
  const cleanup = () => deleteStale()
    .then((n) => n && logger.info('Refresh token usang dihapus', { count: n }))
    .catch((err) => logger.error('Gagal membersihkan refresh token', { error: err.message }));
  cleanup();
  setInterval(cleanup, 6 * 60 * 60_000).unref();

  // Graceful shutdown: selesaikan request yang berjalan, lalu tutup pool DB
  const shutdown = (signal) => {
    logger.info(`${signal} diterima, mematikan server...`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref(); // paksa keluar jika macet
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => logger.error('Unhandled rejection', { reason: String(reason) }));

start();
