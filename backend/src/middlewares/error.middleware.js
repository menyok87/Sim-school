/**
 * Error handling terpusat.
 *
 * Semua error (dilempar di controller/service/model) berakhir di sini dan
 * diubah menjadi response JSON yang konsisten:
 *   { success: false, message, errors? }
 *
 * Express 5 otomatis meneruskan rejected Promise dari handler async ke sini,
 * jadi tidak perlu wrapper asyncHandler / try-catch di setiap controller.
 */
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';

// Pemetaan kode error PostgreSQL yang umum -> HTTP status yang bermakna
const PG_ERRORS = {
  '23505': [409, 'Data sudah ada (duplikat)'],
  '23503': [409, 'Data terkait tidak ditemukan atau masih digunakan'],
  '23514': [422, 'Data melanggar aturan validasi database'],
  '23P01': [409, 'Data bentrok dengan data lain (mis. jadwal tumpang tindih)'],
  '22P02': [400, 'Format data tidak valid'],
  '22007': [400, 'Format tanggal/waktu tidak valid'],
};

// 404 untuk route yang tidak terdaftar
export function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = 500;
  let message = 'Terjadi kesalahan pada server';
  let errors;
  let code;

  if (err instanceof ApiError) {
    status = err.statusCode;
    message = err.message;
    errors = err.details;
    code = err.code;
  } else if (err.type === 'entity.parse.failed') {
    // Body JSON rusak
    status = 400;
    message = 'Body request bukan JSON yang valid';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Ukuran body request terlalu besar';
  } else if (err.code && PG_ERRORS[err.code]) {
    [status, message] = PG_ERRORS[err.code];
    // detail constraint hanya ditampilkan di non-production
    if (!env.isProduction) errors = { constraint: err.constraint, detail: err.detail };
  }

  // Error 5xx = bug/infrastruktur -> log lengkap dengan stack trace
  if (status >= 500) {
    logger.error('Unhandled error', {
      method: req.method, url: req.originalUrl, userId: req.user?.id,
      error: err.message, stack: err.stack,
    });
  }

  const body = { success: false, message };
  if (code) body.code = code;
  if (errors) body.errors = errors;
  // Bantu debugging saat development, jangan pernah bocorkan stack di production
  if (!env.isProduction && status >= 500) body.stack = err.stack;

  res.status(status).json(body);
}
