/**
 * Entry point: cek koneksi DB, jalankan HTTP server, dan graceful shutdown.
 */
import env from './config/env.js';
import app from './app.js';
import { pool, checkConnection } from './config/database.js';
import logger from './utils/logger.js';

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
