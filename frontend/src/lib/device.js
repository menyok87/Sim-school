/**
 * Nama perangkat yang dikirim saat login, tampil di halaman "Perangkat yang login".
 */
import { Capacitor } from '@capacitor/core';

export function getDeviceName() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /Firefox\//.test(ua) ? 'Firefox'
      : /Chrome\//.test(ua) ? 'Chrome'
        : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Android/.test(ua) ? 'Android'
    : /iPhone|iPad/.test(ua) ? 'iOS'
      : /Windows/.test(ua) ? 'Windows'
        : /Mac OS/.test(ua) ? 'macOS'
          : /Linux/.test(ua) ? 'Linux' : 'Perangkat';

  return Capacitor.isNativePlatform() ? `Aplikasi ${os}` : `${browser} · ${os}`;
}
