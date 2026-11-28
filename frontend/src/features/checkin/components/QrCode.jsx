import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';

/** Render QR ke <canvas>. Latar putih & margin cukup agar mudah dibaca kamera. */
export function QrCode({ value, size = 320, className }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    QRCode.toCanvas(ref.current, value, { width: size, margin: 2, errorCorrectionLevel: 'M' })
      .catch(() => {});
  }, [value, size]);
  return <canvas ref={ref} className={className} role="img" aria-label="QR presensi" />;
}
