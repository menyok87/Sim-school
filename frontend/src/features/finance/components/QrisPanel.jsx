/**
 * Panel QRIS: QR nominal pas + hitung mundur + petunjuk + unduh QR.
 *
 * Membayar dari HP yang sama (tidak bisa scan layar sendiri): unduh QR lalu
 * pilih "unggah dari galeri" di aplikasi e-wallet / m-banking.
 */
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Capacitor } from '@capacitor/core';
import { Download, FlaskConical, Timer } from 'lucide-react';
import { QrCode } from '../../../components/ui/QrCode';
import { Button } from '../../../components/ui/Button';
import { formatRupiah } from '../../../lib/money';

function useSecondsLeft(expiresAt) {
  const calc = () => Math.max(0, Math.floor((new Date(expiresAt) - Date.now()) / 1000));
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    const t = setInterval(() => setLeft(calc()), 1000);
    return () => clearInterval(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt]);
  return left;
}

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function QrisPanel({ payment, onExpired, onSimulatePay, simulating }) {
  const left = useSecondsLeft(payment.expires_at);
  const isNative = Capacitor.isNativePlatform();

  // Saat waktu habis, minta induk memeriksa status ke server (bisa jadi dibayar di detik terakhir)
  useEffect(() => {
    if (left === 0) onExpired?.();
  }, [left, onExpired]);

  const download = async () => {
    const url = await QRCode.toDataURL(payment.qr_string, { width: 800, margin: 4 });
    const a = document.createElement('a');
    a.href = url;
    a.download = `QRIS-${payment.order_id}.png`;
    a.click();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[2rem] bg-white p-5 text-slate-900 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between">
          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-sm font-black tracking-widest text-white">QRIS</span>
          <span className="max-w-[60%] truncate text-sm font-semibold text-slate-600">{payment.merchant_name}</span>
        </div>

        <div className="mx-auto mt-3 w-full max-w-[18rem]">
          {payment.qr_string
            ? <QrCode value={payment.qr_string} size={560} className="aspect-square !h-auto !w-full" />
            : <img src={payment.qr_image_url} alt="QR pembayaran QRIS" className="aspect-square w-full" />}
        </div>

        <p className="mt-2 text-center text-sm text-slate-500">Total bayar</p>
        <p className="text-center text-3xl font-extrabold tracking-tight">{formatRupiah(payment.amount)}</p>

        <div className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-rose-600" aria-live="polite">
          <Timer aria-hidden className="size-4" />
          {left > 0 ? `Berlaku ${mmss(left)}` : 'Memeriksa status…'}
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 text-sm text-white/70" role="status">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-sky-400 opacity-75" />
          <span className="relative inline-flex size-2.5 rounded-full bg-sky-400" />
        </span>
        Menunggu pembayaran · status diperbarui otomatis
      </div>

      {payment.qr_string && !isNative && (
        <Button variant="glass" className="w-full" onClick={download}>
          <Download aria-hidden className="size-4" /> Unduh QR
        </Button>
      )}

      <ol className="glass list-decimal space-y-1.5 rounded-3xl py-4 pl-10 pr-5 text-sm text-white/80">
        <li>Buka aplikasi e-wallet atau m-banking (GoPay, OVO, DANA, ShopeePay, LinkAja, BCA, BRI, Mandiri, dll).</li>
        <li>Pilih menu <b>Scan / QRIS</b>, lalu scan QR di atas.</li>
        <li>
          Membayar dari HP ini?{' '}
          {isNative ? 'Screenshot QR ini' : 'Unduh QR'}, lalu pilih <b>unggah dari galeri</b> di menu scan aplikasi pembayaran.
        </li>
        <li>Pastikan nominal sesuai, lalu konfirmasi pembayaran.</li>
      </ol>

      {payment.gateway === 'mock' && (
        <Button variant="ghost" className="w-full border border-dashed border-white/25" onClick={onSimulatePay} loading={simulating}>
          <FlaskConical aria-hidden className="size-4" /> Simulasikan bayar (mode dev)
        </Button>
      )}
    </div>
  );
}
