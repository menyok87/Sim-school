/**
 * Logger ringan berformat JSON (mudah di-parse oleh Loki/ELK/CloudWatch).
 * Bisa diganti pino/winston tanpa mengubah pemanggil karena API-nya sama:
 * logger.info(message, meta), logger.warn(...), logger.error(...), logger.debug(...)
 */
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const current = process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug');

function log(level, message, meta = {}) {
  if (LEVELS[level] > LEVELS[current]) return;
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...meta });
  (level === 'error' ? console.error : console.log)(line);
}

export default {
  error: (msg, meta) => log('error', msg, meta),
  warn: (msg, meta) => log('warn', msg, meta),
  info: (msg, meta) => log('info', msg, meta),
  debug: (msg, meta) => log('debug', msg, meta),
};
