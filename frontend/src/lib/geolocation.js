/**
 * Ambil lokasi GPS satu kali.
 * @capacitor/geolocation memakai GPS native di Android (lengkap dengan dialog izin)
 * dan navigator.geolocation di web — satu API untuk keduanya.
 */
import { Geolocation } from '@capacitor/geolocation';

export class LocationError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const MESSAGES = {
  DENIED: 'Izin lokasi ditolak. Aktifkan izin Lokasi untuk aplikasi ini di Pengaturan, lalu coba lagi.',
  UNAVAILABLE: 'Lokasi tidak tersedia. Pastikan GPS/Lokasi di HP Anda aktif.',
  TIMEOUT: 'Mencari lokasi terlalu lama. Coba di dekat jendela atau area terbuka.',
};

/**
 * @returns {Promise<{latitude:number, longitude:number, accuracy:number}>}
 * @throws {LocationError}
 */
export async function getCurrentLocation() {
  try {
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true, // pakai GPS, bukan hanya jaringan seluler/Wi-Fi
      timeout: 20_000,
      maximumAge: 10_000,       // boleh pakai hasil ≤10 detik terakhir
    });
    const { latitude, longitude, accuracy } = pos.coords;
    return { latitude, longitude, accuracy };
  } catch (err) {
    const msg = String(err?.message ?? '').toLowerCase();
    // Web: GeolocationPositionError.code 1/2/3; native: pesan teks dari plugin
    if (err?.code === 1 || msg.includes('denied') || msg.includes('permission')) throw new LocationError('DENIED', MESSAGES.DENIED);
    if (err?.code === 3 || msg.includes('timeout')) throw new LocationError('TIMEOUT', MESSAGES.TIMEOUT);
    throw new LocationError('UNAVAILABLE', MESSAGES.UNAVAILABLE);
  }
}
