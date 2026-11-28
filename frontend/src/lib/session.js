/**
 * Session manager — satu-satunya tempat yang memegang token.
 *
 *  - Access token  : HANYA di memori (variabel modul). Tidak disimpan di storage
 *                    sehingga tidak bisa dicuri dari storage; hilang saat app ditutup
 *                    lalu diperoleh lagi lewat refresh token.
 *  - Refresh token : di storage persisten (lib/storage.js) agar user tetap login.
 *
 * refreshSession() bersifat SINGLE-FLIGHT:
 *  - Dalam satu tab: banyak request yang gagal 401 bersamaan hanya memicu SATU refresh.
 *  - Antar tab (web): memakai Web Locks API. Backend merotasi refresh token dan
 *    menganggap pemakaian ulang token lama sebagai pencurian (semua sesi dicabut),
 *    jadi dua tab TIDAK BOLEH me-refresh dengan token yang sama. Di dalam lock,
 *    token selalu dibaca ulang dari storage sehingga tab kedua memakai token terbaru.
 */
import axios from 'axios';
import { storage } from './storage';

export const API_URL = import.meta.env.VITE_API_URL || '/api/v1';
const REFRESH_KEY = 'sim.refresh_token';

let accessToken = null;
let sessionId = null;
let inFlight = null;
const listeners = new Set();

// Client polos TANPA interceptor, khusus endpoint auth, agar tidak terjadi loop refresh
const rawClient = axios.create({ baseURL: API_URL, timeout: 15_000 });

export const getAccessToken = () => accessToken;
/** ID sesi perangkat ini (family_id di backend), untuk menandai "Perangkat ini". */
export const getSessionId = () => sessionId;
export const getRefreshToken = () => storage.get(REFRESH_KEY);

export async function saveSession({ access_token: at, refresh_token: rt, session_id: sid }) {
  accessToken = at;
  sessionId = sid ?? sessionId;
  if (rt) await storage.set(REFRESH_KEY, rt);
}

export async function clearSession() {
  accessToken = null;
  sessionId = null;
  await storage.remove(REFRESH_KEY);
}

/**
 * Berlangganan event sesi: ('refreshed', user) | ('expired').
 * Dipakai auth store agar UI ikut ter-update / ter-logout.
 * @returns {() => void} fungsi unsubscribe
 */
export function onSessionEvent(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const emit = (type, payload) => listeners.forEach((l) => l(type, payload));

const withCrossTabLock = (fn) => (
  typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('sim-session-refresh', fn)
    : fn()
);

/**
 * Minta access token baru memakai refresh token.
 * @returns {Promise<object>} data sesi (access_token, refresh_token, user, ...)
 * @throws jika sesi sudah tidak valid (user harus login ulang)
 */
export function refreshSession() {
  if (!inFlight) {
    inFlight = withCrossTabLock(async () => {
      const refreshToken = await getRefreshToken(); // baca ulang DI DALAM lock
      if (!refreshToken) throw new Error('NO_REFRESH_TOKEN');

      try {
        const { data } = await rawClient.post('/auth/refresh', { refresh_token: refreshToken });
        await saveSession(data.data);
        emit('refreshed', data.data.user);
        return data.data;
      } catch (err) {
        // Hanya 401 (sesi dicabut/kedaluwarsa) yang membuat user logout.
        // Error jaringan (offline) TIDAK menghapus sesi: user tetap login saat sinyal kembali.
        if (err.response?.status === 401) {
          await clearSession();
          emit('expired');
        }
        throw err;
      }
    }).finally(() => { inFlight = null; });
  }
  return inFlight;
}

/** Panggilan endpoint auth publik (login/logout) memakai client tanpa interceptor. */
export const authClient = rawClient;
