/**
 * Layar QR presensi (guru) — ditampilkan di HP/laptop guru atau proyektor kelas.
 *
 *  - Membuka sesi saat halaman dibuka (aman diulang: backend memakai 1 sesi per jadwal/hari).
 *  - QR diambil ulang tepat saat periode berganti (rotates_in dari server).
 *  - Daftar siswa yang sudah scan diperbarui tiap 5 detik.
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { ArrowLeft, CheckCircle2, Lock, MapPin, ScanLine } from 'lucide-react';
import { closeSession, fetchQr, openSession } from '../api';
import { attendanceKeys, fetchSheet } from '../../attendance/api';
import { QrCode } from '../../../components/ui/QrCode';
import { STATUS_BY_KEY } from '../../../constants/attendanceStatus';
import { todayWIB } from '../../../lib/date';
import { cn } from '../../../lib/cn';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Alert';
import { Spinner } from '../../../components/ui/Spinner';

const timeOf = (iso) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(iso));

/** Hitung mundur lokal antar-refresh QR */
function useCountdown(seconds, resetKey) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [seconds, resetKey]);
  return left;
}

export default function QrSessionPage() {
  const { scheduleId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const date = todayWIB();
  const sheetUrl = `/presensi/${scheduleId}?tanggal=${date}`;

  const opened = useQuery({
    queryKey: ['checkin', 'open', Number(scheduleId), date],
    queryFn: () => openSession(Number(scheduleId)),
    retry: false,
    gcTime: 0,
  });
  const sessionId = opened.data?.session.id;

  const qr = useQuery({
    queryKey: ['checkin', 'qr', sessionId],
    queryFn: () => fetchQr(sessionId),
    enabled: Boolean(sessionId),
    retry: false,
    // Ambil QR baru sesaat setelah periode berganti
    refetchInterval: (q) => (q.state.error ? false : ((q.state.data?.rotates_in ?? 5) * 1000) + 300),
    refetchIntervalInBackground: true,
  });
  const current = qr.data ?? opened.data;
  const sessionClosed = qr.error?.code === 'SESSION_CLOSED';

  const sheet = useQuery({
    queryKey: attendanceKeys.sheet(scheduleId, date),
    queryFn: () => fetchSheet(scheduleId, date),
    enabled: Boolean(sessionId),
    refetchInterval: sessionClosed ? false : 5000,
  });
  const scanned = (sheet.data?.items ?? [])
    .filter((i) => i.method === 'qr')
    .sort((a, b) => new Date(b.checked_in_at) - new Date(a.checked_in_at));
  const total = sheet.data?.total_students ?? 0;

  const left = useCountdown(current?.rotates_in ?? 0, qr.dataUpdatedAt || opened.dataUpdatedAt);

  const close = useMutation({
    mutationFn: () => closeSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      navigate(sheetUrl, { replace: true });
    },
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe flex items-center gap-2 px-2 pb-2">
        <button type="button" onClick={() => navigate(sheetUrl)} aria-label="Kembali"
          className="grid size-11 place-items-center rounded-full hover:bg-white/10">
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0">
          <p className="truncate font-bold">Presensi QR</p>
          {current && <p className="truncate text-xs text-white/60">{current.session.subject_name} · {current.session.class_name}</p>}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-8">
        {opened.isPending && <div className="grid flex-1 place-items-center"><Spinner className="size-8" /></div>}

        {opened.error && (
          <div className="space-y-4 pt-6">
            <Alert type="error">{opened.error.message}</Alert>
            <Button variant="glass" className="w-full" onClick={() => navigate(sheetUrl)}>Kembali ke lembar presensi</Button>
          </div>
        )}

        {current && (
          <>
            <div className="relative mx-auto w-full max-w-[22rem] rounded-[2rem] bg-white p-4 shadow-2xl shadow-black/40">
              <QrCode value={current.qr_token} size={600} className={cn('aspect-square !h-auto !w-full', sessionClosed && 'opacity-10 blur-sm')} />
              {sessionClosed && (
                <div className="absolute inset-0 grid place-items-center text-center text-slate-800">
                  <div><Lock className="mx-auto mb-2 size-10" /><p className="font-bold">Sesi ditutup</p></div>
                </div>
              )}
            </div>

            {!sessionClosed && (
              <div className="text-center">
                <div className="mx-auto h-1.5 max-w-[22rem] overflow-hidden rounded-full bg-white/10" aria-hidden>
                  <div className="h-full rounded-full bg-sky-400 transition-[width] duration-1000 ease-linear"
                    style={{ width: `${(left / current.rotate_seconds) * 100}%` }} />
                </div>
                <p className="mt-2 text-sm text-white/60">QR berganti dalam {left} detik</p>
                <p className="mt-3 text-sm text-white/80">
                  <ScanLine aria-hidden className="mr-1.5 inline size-4 align-[-3px] text-sky-300" />
                  Siswa buka menu <b>Scan</b> di aplikasi lalu arahkan kamera ke QR ini
                </p>
              </div>
            )}

            <section className="glass rounded-3xl p-4" aria-live="polite">
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="font-semibold">Sudah scan</h2>
                <p className="text-2xl font-bold">{scanned.length}<span className="text-base font-medium text-white/50"> / {total}</span></p>
              </div>
              {scanned.length === 0 ? (
                <p className="py-3 text-center text-sm text-white/50">Menunggu siswa melakukan scan…</p>
              ) : (
                <ul className="max-h-64 divide-y divide-white/10 overflow-y-auto">
                  {scanned.map((s) => (
                    <li key={s.student_id} className="flex items-center gap-3 py-2">
                      <CheckCircle2 aria-hidden className="size-5 shrink-0 text-emerald-300" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{s.student_name}</p>
                        <p className="flex items-center gap-1 text-xs text-white/50">
                          {timeOf(s.checked_in_at)} WIB · <MapPin aria-hidden className="size-3" /> {Math.round(s.distance_m)} m
                        </p>
                      </div>
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', STATUS_BY_KEY[s.status].soft)}>
                        {STATUS_BY_KEY[s.status].label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {close.error && <Alert type="error">{close.error.message}</Alert>}
            <Button variant={sessionClosed ? 'primary' : 'danger'} className="w-full"
              loading={close.isPending}
              onClick={() => (sessionClosed ? navigate(sheetUrl, { replace: true }) : close.mutate())}>
              {sessionClosed ? 'Kembali ke lembar presensi' : 'Tutup sesi & lengkapi presensi'}
            </Button>
          </>
        )}
      </main>
    </div>
  );
}
