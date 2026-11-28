/**
 * Middleware validasi request menggunakan Zod.
 *
 *   router.post('/', validate({ body: bulkSchema }), controller.bulkUpsert)
 *
 * Data yang lolos validasi (sudah di-coerce & dibersihkan dari field asing)
 * disimpan di req.validated.{body,query,params}. Controller WAJIB membaca dari
 * req.validated, bukan req.body mentah.
 * (Express 5 menjadikan req.query read-only, sehingga tidak bisa ditimpa.)
 */
import ApiError from '../utils/ApiError.js';

export const validate = (schemas) => (req, _res, next) => {
  req.validated = {};
  const errors = [];

  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (result.success) {
      req.validated[part] = result.data;
    } else {
      for (const issue of result.error.issues) {
        errors.push({ location: part, field: issue.path.join('.') || part, message: issue.message });
      }
    }
  }

  if (errors.length) return next(ApiError.badRequest('Validasi gagal', errors));
  return next();
};
