/**
 * Instance axios untuk SEMUA request API aplikasi.
 *
 *  1. Request : sisipkan header Authorization: Bearer <access_token>.
 *  2. Response: jika 401 (token kedaluwarsa / belum ada di memori),
 *               refresh sekali lalu ulangi request secara otomatis.
 *  3. Error   : dinormalisasi menjadi ApiError { status, code, message, errors }
 *               supaya komponen cukup menampilkan error.message.
 */
import axios from 'axios';
import { API_URL, getAccessToken, refreshSession } from './session';

export const api = axios.create({ baseURL: API_URL, timeout: 20_000 });

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (status === 401 && original && !original._retried) {
      original._retried = true;
      try {
        await refreshSession();
        original.headers.Authorization = `Bearer ${getAccessToken()}`;
        return api(original);
      } catch {
        // refresh gagal -> lanjut lempar error asli; store sudah menerima event 'expired'
      }
    }
    return Promise.reject(toApiError(error));
  },
);

export class ApiError extends Error {
  constructor({ status, code, message, errors }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

/** Ubah error axios menjadi pesan yang ramah pengguna. */
export function toApiError(error) {
  if (error instanceof ApiError) return error;
  if (error.response) {
    const body = error.response.data ?? {};
    return new ApiError({
      status: error.response.status,
      code: body.code,
      message: body.message || 'Terjadi kesalahan, silakan coba lagi',
      errors: body.errors,
    });
  }
  if (error.code === 'ECONNABORTED') {
    return new ApiError({ status: 0, code: 'TIMEOUT', message: 'Server tidak merespons. Periksa koneksi Anda.' });
  }
  return new ApiError({ status: 0, code: 'NETWORK', message: 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.' });
}
