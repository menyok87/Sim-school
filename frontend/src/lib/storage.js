/**
 * Penyimpanan persisten lintas platform.
 *
 * @capacitor/preferences:
 *  - Android : SharedPreferences (tetap ada walau WebView membersihkan cache)
 *  - Web     : localStorage
 *
 * Catatan keamanan: SharedPreferences tidak terenkripsi. Jika dibutuhkan
 * proteksi lebih (perangkat di-root), ganti implementasi di file ini dengan
 * plugin secure storage (Android Keystore) — pemanggil tidak perlu diubah.
 */
import { Preferences } from '@capacitor/preferences';

export const storage = {
  async get(key) {
    const { value } = await Preferences.get({ key });
    return value;
  },
  set: (key, value) => Preferences.set({ key, value }),
  remove: (key) => Preferences.remove({ key }),
};
