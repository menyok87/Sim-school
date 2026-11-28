/**
 * Pemanggilan endpoint /auth. Login & logout memakai authClient (tanpa
 * interceptor refresh); sisanya memakai api (butuh access token).
 */
import { api, toApiError } from '../../lib/api';
import { authClient } from '../../lib/session';
import { getDeviceName } from '../../lib/device';

const unwrap = (res) => res.data.data;

export async function loginRequest({ identifier, password }) {
  try {
    return unwrap(await authClient.post('/auth/login', { identifier, password, device_name: getDeviceName() }));
  } catch (err) {
    throw toApiError(err);
  }
}

export async function logoutRequest(refreshToken) {
  // Best effort: walau gagal (offline), sesi lokal tetap dihapus
  await authClient.post('/auth/logout', { refresh_token: refreshToken }).catch(() => {});
}

export const fetchMe = async () => unwrap(await api.get('/auth/me'));
export const fetchSessions = async () => unwrap(await api.get('/auth/sessions'));
export const revokeSession = async (sessionId) => unwrap(await api.delete(`/auth/sessions/${sessionId}`));
export const logoutAllRequest = async () => unwrap(await api.post('/auth/logout-all'));
export const changePasswordRequest = async (body) => unwrap(await api.patch('/auth/password', body));
