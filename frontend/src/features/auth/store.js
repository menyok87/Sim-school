/**
 * Auth store (Zustand) — state global tentang SIAPA yang login.
 *
 * status:
 *  - 'booting'          : app baru dibuka, sedang memulihkan sesi dari refresh token
 *  - 'authenticated'    : user login
 *  - 'unauthenticated'  : belum/tidak login
 *
 * Token TIDAK disimpan di store (lihat lib/session.js); store hanya menyimpan
 * data user untuk UI. Data server lainnya dikelola React Query.
 */
import { create } from 'zustand';
import { queryClient } from '../../lib/queryClient';
import {
  clearSession, getRefreshToken, onSessionEvent, refreshSession, saveSession,
} from '../../lib/session';
import { loginRequest, logoutRequest, logoutAllRequest, changePasswordRequest } from './api';

export const useAuthStore = create((set) => ({
  status: 'booting',
  user: null,
  /** Pesan untuk ditampilkan di halaman login, mis. "Sesi berakhir". */
  notice: null,

  /** Dipanggil sekali saat app start: pulihkan sesi jika ada refresh token. */
  async bootstrap() {
    if (!(await getRefreshToken())) {
      set({ status: 'unauthenticated', user: null });
      return;
    }
    try {
      const session = await refreshSession();
      set({ status: 'authenticated', user: session.user });
    } catch (err) {
      // Offline saat app dibuka: tidak bisa memverifikasi sesi -> minta login lagi,
      // tetapi refresh token TIDAK dihapus (kecuali server menjawab 401) sehingga
      // percobaan berikutnya saat online tetap bisa memulihkan sesi.
      set({
        status: 'unauthenticated',
        user: null,
        notice: err.response ? null : 'Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.',
      });
    }
  },

  async login(credentials) {
    const session = await loginRequest(credentials);
    await saveSession(session);
    set({ status: 'authenticated', user: session.user, notice: null });
    return session.user;
  },

  async logout() {
    await logoutRequest(await getRefreshToken());
    await clearSession();
    queryClient.clear(); // jangan sampai data user sebelumnya terlihat user berikutnya
    set({ status: 'unauthenticated', user: null, notice: null });
  },

  async logoutAll() {
    await logoutAllRequest();
    await clearSession();
    queryClient.clear();
    set({ status: 'unauthenticated', user: null, notice: 'Anda telah keluar dari semua perangkat.' });
  },

  /** Ganti password: server mencabut sesi lain & mengirim token baru untuk perangkat ini. */
  async changePassword(body) {
    const session = await changePasswordRequest(body);
    await saveSession(session);
    set({ user: session.user });
  },

  setUser: (user) => set({ user }),
}));

// Sinkronkan store dengan event dari session manager (refresh di background)
onSessionEvent((type, payload) => {
  if (type === 'refreshed') {
    useAuthStore.setState({ user: payload });
  } else if (type === 'expired') {
    queryClient.clear();
    useAuthStore.setState({
      status: 'unauthenticated',
      user: null,
      notice: 'Sesi Anda telah berakhir. Silakan login kembali.',
    });
  }
});
