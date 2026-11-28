/**
 * Error terstruktur untuk response HTTP.
 * Lempar ApiError dari service/controller; error middleware yang akan
 * mengubahnya menjadi response JSON yang konsisten.
 *
 *   throw ApiError.notFound('Jadwal tidak ditemukan');
 */
export default class ApiError extends Error {
  /**
   * @param {number} statusCode  HTTP status
   * @param {string} message     Pesan yang aman ditampilkan ke user
   * @param {object} [details]   Info tambahan (mis. daftar field invalid)
   * @param {string} [code]      Kode mesin-terbaca untuk frontend (mis. 'TOKEN_EXPIRED')
   */
  constructor(statusCode, message, details, code) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
    this.code = code;
  }

  static badRequest(msg = 'Permintaan tidak valid', details) { return new ApiError(400, msg, details); }
  static unauthorized(msg = 'Silakan login terlebih dahulu', code) { return new ApiError(401, msg, undefined, code); }
  static forbidden(msg = 'Anda tidak memiliki akses ke resource ini') { return new ApiError(403, msg); }
  static notFound(msg = 'Data tidak ditemukan') { return new ApiError(404, msg); }
  static conflict(msg = 'Data bentrok dengan data yang sudah ada', details) { return new ApiError(409, msg, details); }
  static unprocessable(msg = 'Data tidak dapat diproses', details) { return new ApiError(422, msg, details); }
}
