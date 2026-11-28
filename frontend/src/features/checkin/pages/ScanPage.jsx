/**
 * Scan presensi (siswa).
 *
 * Lokasi GPS dicari BERSAMAAN dengan kamera menyala, sehingga saat QR terbaca
 * lokasi biasanya sudah siap dan presensi langsung terkirim.
 *
 * Fase: scanning -> submitting -> success | error  (error -> "Scan ulang" -> scanning)
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import QrScanner from 'qr-scanner';
import {
  ArrowLeft, CameraOff, CheckCircle2, Clock, Loader2, MapPin, MapPinOff, RotateCcw, XCircle,
} from 'lucide-react';
import { checkIn } from '../api';
import { getCurrentLocation } from '../../../lib/geolocation';
import { formatTime } from '../../../lib/date';
import { cn } from '../../../lib/cn';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';

const QR_PREFIX = 'SIMQR1.';
const timeOf = (iso) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(iso));

function cameraErrorMessage(err) {
  const text = String(err?.name ?? err ?? '');
  if (/NotAllowed|Permission/i.test(text)) return 'Izin kamera ditolak. Aktifkan izin Kamera untuk aplikasi ini di Pengaturan, lalu coba lagi.';
  if (/not found|NotFound/i.test(text)) return 'Kamera tidak ditemukan di perangkat ini.';
  return 'Kamera tidak dapat dibuka. Tutup aplikasi lain yang memakai kamera lalu coba lagi.';
}

/** Hook lokasi: mulai mencari saat dipanggil, menyimpan promise agar bisa ditunggu saat submit */
function useLocation() {
  const [state, setState] = useState({ status: 'loading' });
  const promiseRef = useRef(null);

  const request = useCallback(() => {
    setState({ status: 'loading' });
    const p = getCurrentLocation();
    promiseRef.current = p;
    p.then((value) => setState({ status: 'ready', value }))
      .catch((error) => setState({ status: 'error', error }));
    return p;
  }, []);

  useEffect(() => { request(); }, [request]);
  return { state, request, promiseRef };
}

function LocationChip({ state, onRetry }) {
  if (state.status === 'loading') {
    return <span className="inline-flex items-center gap-1.5"><Loader2 aria-hidden className="size-4 animate-spin" /> Mencari lokasi…</span>;
  }
  if (state.status === 'ready') {
    return <span className="inline-flex items-center gap-1.5 text-emerald-200"><MapPin aria-hidden className="size-4" /> Lokasi siap (±{Math.round(state.value.accuracy)} m)</span>;
  }
  return (
    <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 text-amber-200 underline-offset-2 hover:underline">
      <MapPinOff aria-hidden className="size-4" /> Lokasi gagal · coba lagi
    </button>
  );
}

export default function ScanPage() {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const handledRef = useRef(false); // cegah satu QR diproses berkali-kali
  const [phase, setPhase] = useState('scanning');
  const [cameraError, setCameraError] = useState(null);
  const [hint, setHint] = useState(null);
  const [result, setResult] = useState(null);
  const location = useLocation();

  const submit = useCallback(async (qrToken) => {
    setPhase('submitting');
    try {
      let coords;
      try {
        coords = await location.promiseRef.current;
      } catch {
        coords = await location.request(); // satu kali coba ulang otomatis
      }
      const body = await checkIn({ qr_token: qrToken, ...coords });
      setResult({ ok: true, message: body.message, data: body.data });
      setPhase('success');
    } catch (err) {
      setResult({ ok: false, message: err.message, code: err.code });
      setPhase('error');
    }
  }, [location]);

  // Ref ke versi submit terbaru: callback scanner memakai ini sehingga kamera
  // TIDAK dinyalakan ulang setiap kali komponen re-render.
  const submitRef = useRef(submit);
  submitRef.current = submit;

  // Nyalakan kamera selama fase scanning
  useEffect(() => {
    if (phase !== 'scanning' || !videoRef.current) return undefined;
    handledRef.current = false;
    setCameraError(null);

    const scanner = new QrScanner(videoRef.current, ({ data }) => {
      if (handledRef.current) return;
      if (!data.startsWith(QR_PREFIX)) {
        setHint('Ini bukan QR presensi. Arahkan kamera ke QR di layar guru.');
        return;
      }
      handledRef.current = true;
      scanner.stop();
      if (navigator.vibrate) navigator.vibrate(60);
      submitRef.current(data);
    }, {
      preferredCamera: 'environment',
      returnDetailedScanResult: true,
      maxScansPerSecond: 8,
      highlightScanRegion: false,
    });

    scanner.start().catch((err) => setCameraError(cameraErrorMessage(err)));
    return () => { scanner.stop(); scanner.destroy(); };
  }, [phase]);

  const rescan = () => {
    setResult(null);
    setHint(null);
    // Masalah lokasi -> cari ulang lokasi sebelum scan berikutnya
    if (['OUTSIDE_SCHOOL', 'LOCATION_INACCURATE', 'DENIED', 'TIMEOUT', 'UNAVAILABLE'].includes(result?.code)) location.request();
    setPhase('scanning');
  };

  return (
    <div className="flex min-h-dvh flex-col bg-black/40">
      <header className="pt-safe flex items-center gap-2 px-2 pb-2">
        <button type="button" onClick={() => navigate('/')} aria-label="Kembali"
          className="grid size-11 place-items-center rounded-full hover:bg-white/10">
          <ArrowLeft className="size-5" />
        </button>
        <p className="font-bold">Scan Presensi</p>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-8">
        {(phase === 'scanning' || phase === 'submitting') && (
          <>
            <div className="relative aspect-square w-full overflow-hidden rounded-[2rem] bg-black">
              <video ref={videoRef} className="size-full object-cover" muted playsInline />
              {/* Bingkai bidik */}
              <div aria-hidden className="pointer-events-none absolute inset-[12%] rounded-3xl border-4 border-white/80 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]" />
              {phase === 'submitting' && (
                <div className="absolute inset-0 grid place-items-center bg-black/60">
                  <div className="text-center"><Spinner className="size-8" /><p className="mt-3 text-sm">Mengirim presensi…</p></div>
                </div>
              )}
              {cameraError && (
                <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center">
                  <div>
                    <CameraOff aria-hidden className="mx-auto mb-3 size-10 text-rose-300" />
                    <p className="text-sm">{cameraError}</p>
                    <Button variant="glass" className="mt-4" onClick={() => { setPhase('idle'); setTimeout(() => setPhase('scanning')); }}>
                      Coba lagi
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <p className="text-center text-sm text-white/80">Arahkan kamera ke QR presensi di layar guru</p>
            {hint && <p role="status" className="text-center text-sm text-amber-200">{hint}</p>}
            <div className="glass mx-auto rounded-full px-4 py-2 text-sm">
              <LocationChip state={location.state} onRetry={location.request} />
            </div>
          </>
        )}

        {phase === 'success' && result && (
          <div className="glass mt-6 rounded-[2rem] p-6 text-center">
            <CheckCircle2 aria-hidden className={cn('mx-auto size-16', result.data.status === 'hadir' ? 'text-emerald-300' : 'text-lime-300')} />
            <h1 className="mt-3 text-2xl font-bold">{result.data.status === 'hadir' ? 'Hadir' : 'Terlambat'}</h1>
            <p className="mt-1 text-white/70">{result.message}</p>
            <dl className="mt-5 space-y-2 rounded-2xl bg-white/5 p-4 text-left text-sm">
              <div className="flex justify-between gap-3"><dt className="text-white/50">Mapel</dt><dd className="text-right font-medium">{result.data.subject_name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-white/50">Kelas</dt><dd className="font-medium">{result.data.class_name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-white/50">Jam pelajaran</dt><dd className="font-medium">{formatTime(result.data.start_time)}–{formatTime(result.data.end_time)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-white/50"><Clock aria-hidden className="mr-1 inline size-3.5" />Waktu scan</dt><dd className="font-medium">{timeOf(result.data.checked_in_at)} WIB</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-white/50"><MapPin aria-hidden className="mr-1 inline size-3.5" />Jarak ke sekolah</dt><dd className="font-medium">{Math.round(result.data.distance_m)} m</dd></div>
            </dl>
            <div className="mt-5 grid gap-3">
              <Link to="/riwayat-presensi" className="glass grid h-12 place-items-center rounded-2xl font-semibold hover:bg-white/15">Lihat riwayat presensi</Link>
              <Button variant="ghost" onClick={() => navigate('/')}>Kembali ke beranda</Button>
            </div>
          </div>
        )}

        {phase === 'error' && result && (
          <div className="glass mt-6 rounded-[2rem] p-6 text-center">
            <XCircle aria-hidden className="mx-auto size-16 text-rose-300" />
            <h1 className="mt-3 text-xl font-bold">{result.code === 'ALREADY_RECORDED' ? 'Sudah tercatat' : 'Presensi gagal'}</h1>
            <p role="alert" className="mt-2 text-white/80">{result.message}</p>
            <div className="mt-6 grid gap-3">
              {result.code === 'ALREADY_RECORDED' ? (
                <Link to="/riwayat-presensi" className="glass grid h-12 place-items-center rounded-2xl font-semibold hover:bg-white/15">Lihat riwayat presensi</Link>
              ) : (
                <Button onClick={rescan}><RotateCcw aria-hidden className="size-4" /> Scan ulang</Button>
              )}
              <Button variant="ghost" onClick={() => navigate('/')}>Kembali ke beranda</Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
