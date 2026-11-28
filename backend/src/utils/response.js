/**
 * Format response sukses yang seragam untuk seluruh API:
 *   { success: true, message, data, meta? }
 * Frontend cukup membaca satu bentuk response.
 */
export function sendSuccess(res, { status = 200, message = 'OK', data = null, meta } = {}) {
  const body = { success: true, message, data };
  if (meta) body.meta = meta;
  return res.status(status).json(body);
}
