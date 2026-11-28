/**
 * Lembar presensi satu jadwal (guru/admin).
 *
 * Alur:
 *  - Siswa yang belum diabsen otomatis diisi "Hadir" (kasus paling umum) sehingga
 *    guru cukup mengubah siswa yang tidak hadir, lalu Simpan.
 *  - Yang dikirim ke server HANYA baris yang berubah dibanding data tersimpan.
 *  - Status Alpa/Bolos memicu WhatsApp ke orang tua (diproses backend setelah simpan).
 *  - Meninggalkan halaman dengan perubahan belum disimpan -> minta konfirmasi.
 */
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, CheckCheck, MessageCircle, QrCode, Save, UserX } from 'lucide-react';
import { attendanceKeys, fetchSheet, submitAttendance } from '../api';
import { StatusPicker } from '../components/StatusPicker';
import { ATTENDANCE_STATUSES, NOTIFIABLE, STATUS_BY_KEY } from '../../../constants/attendanceStatus';
import { formatDate, formatTime, todayWIB } from '../../../lib/date';
import { cn } from '../../../lib/cn';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Alert';
import { Spinner } from '../../../components/ui/Spinner';

function Header({ title, subtitle, onBack, action }) {
  return (
    <header className="pt-safe sticky top-0 z-20 flex items-center gap-2 border-b border-white/10 bg-brand-900/70 px-2 pb-2 backdrop-blur-xl">
      <button type="button" onClick={onBack} aria-label="Kembali" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10">
        <ArrowLeft className="size-5" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{title}</p>
        {subtitle && <p className="truncate text-xs text-white/60">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export default function AttendanceSheetPage() {
  const { scheduleId } = useParams();
  const [params] = useSearchParams();
  const date = params.get('tanggal') ?? todayWIB();
  const navigate = useNavigate();
  const goBack = () => navigate(`/presensi?tanggal=${date}`);

  // Pesan hasil simpan disimpan di sini (bukan di form) agar tetap tampil
  // setelah form di-reset dengan data terbaru dari server.
  const [result, setResult] = useState(null);

  const { data, isPending, error, dataUpdatedAt } = useQuery({
    queryKey: attendanceKeys.sheet(scheduleId, date),
    queryFn: () => fetchSheet(scheduleId, date),
  });

  const title = data ? `${data.schedule.subject_name} · ${data.schedule.class_name}` : 'Presensi';
  const subtitle = data
    ? `${formatDate(date, { short: true })} · ${formatTime(data.schedule.start_time)}–${formatTime(data.schedule.end_time)}`
    : formatDate(date);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        title={title}
        subtitle={subtitle}
        onBack={goBack}
        action={date === todayWIB() && (
          // Presensi QR hanya untuk hari ini (backend juga memvalidasi jam pelajaran)
          <Link to={`/presensi/${scheduleId}/qr`}
            className="mr-1 inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-sky-400/20 px-3 text-sm font-semibold text-sky-100 hover:bg-sky-400/30">
            <QrCode aria-hidden className="size-4" /> QR
          </Link>
        )}
      />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4">
        {isPending && <div className="grid place-items-center py-16"><Spinner className="size-7" /></div>}
        {error && <Alert type="error">{error.message}</Alert>}
        {data && (
          // key: form di-inisialisasi ulang setiap kali data server berubah (mis. setelah simpan)
          <SheetForm key={dataUpdatedAt} sheet={data} scheduleId={Number(scheduleId)} date={date}
            result={result} setResult={setResult} />
        )}
      </main>
    </div>
  );
}

function SheetForm({ sheet, scheduleId, date, result, setResult }) {
  const queryClient = useQueryClient();

  // Nilai tersimpan di server, untuk mendeteksi perubahan
  const saved = useMemo(() => Object.fromEntries(
    sheet.items.map((i) => [i.student_id, { status: i.status, note: i.note ?? '' }]),
  ), [sheet]);

  const [draft, setDraft] = useState(() => Object.fromEntries(
    sheet.items.map((i) => [i.student_id, { status: i.status ?? 'hadir', note: i.note ?? '' }]),
  ));

  const changed = sheet.items.filter((i) => {
    const d = draft[i.student_id];
    const s = saved[i.student_id];
    return d.status !== s.status || d.note.trim() !== s.note;
  });
  const unrecorded = sheet.items.filter((i) => !i.status).length;

  const counts = ATTENDANCE_STATUSES.map((s) => ({
    ...s, total: Object.values(draft).filter((d) => d.status === s.key).length,
  }));
  const willNotify = changed.filter((i) => NOTIFIABLE.includes(draft[i.student_id].status)).length;

  // Hanya perubahan yang DIBUAT GURU yang perlu dilindungi dari "tinggalkan halaman".
  // Isian default "Hadir" untuk siswa yang belum diabsen bukan pekerjaan guru.
  const [touched, setTouched] = useState(false);

  const update = (studentId, patch) => {
    setTouched(true);
    setResult(null);
    setDraft((prev) => ({ ...prev, [studentId]: { ...prev[studentId], ...patch } }));
  };

  // Setelah sesi QR: siswa yang tidak scan (belum tercatat) ditandai Alpa sekaligus
  const hasQrRecords = sheet.items.some((i) => i.method === 'qr');
  const markUnrecordedAbsent = () => {
    setTouched(true);
    setResult(null);
    setDraft((prev) => {
      const next = { ...prev };
      sheet.items.filter((i) => !i.status).forEach((i) => { next[i.student_id] = { ...next[i.student_id], status: 'alpa' }; });
      return next;
    });
  };

  const markAllPresent = () => {
    setTouched(true);
    setResult(null);
    setDraft((prev) => Object.fromEntries(Object.entries(prev).map(([id, d]) => [id, { ...d, status: 'hadir', note: '' }])));
  };

  const mutation = useMutation({
    mutationFn: () => submitAttendance({
      schedule_id: scheduleId,
      date,
      records: changed.map((i) => ({
        student_id: i.student_id,
        status: draft[i.student_id].status,
        note: draft[i.student_id].note.trim() || null,
      })),
    }),
    onSuccess: (body) => {
      setResult({ type: 'success', message: body.message });
      queryClient.invalidateQueries({ queryKey: attendanceKeys.sheet(scheduleId, date) });
      queryClient.invalidateQueries({ queryKey: attendanceKeys.schedules(date) });
    },
    onError: (err) => setResult({ type: 'error', message: err.message }),
  });

  // ---- Cegah kehilangan data: konfirmasi sebelum pindah halaman / tutup tab ----
  const hasUnsaved = touched && changed.length > 0 && !mutation.isPending;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (
    hasUnsaved && currentLocation.pathname !== nextLocation.pathname
  ));
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    // eslint-disable-next-line no-alert
    if (window.confirm(`Ada ${changed.length} perubahan yang belum disimpan. Tinggalkan halaman ini?`)) blocker.proceed();
    else blocker.reset();
  }, [blocker, changed.length]);
  useEffect(() => {
    if (!hasUnsaved) return undefined;
    const handler = (e) => { e.preventDefault(); };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsaved]);

  if (sheet.items.length === 0) {
    return <Alert type="info">Belum ada siswa di kelas {sheet.schedule.class_name}.</Alert>;
  }

  return (
    <div className="pb-32">
      {/* Rekap berjalan */}
      <div className="glass mb-4 grid grid-cols-6 gap-1 rounded-3xl p-3 text-center">
        {counts.map((c) => (
          <div key={c.key}>
            <p className="text-xl font-bold">{c.total}</p>
            <p className="text-[11px] text-white/60">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="mb-3 flex items-center justify-between gap-3 px-1">
        <p className="text-sm text-white/60">
          {sheet.total_students} siswa
          {unrecorded > 0 && <span className="text-amber-200"> · {unrecorded} belum disimpan</span>}
        </p>
        {hasQrRecords && unrecorded > 0 ? (
          <Button variant="glass" className="h-9 shrink-0 whitespace-nowrap rounded-xl px-3 text-sm" onClick={markUnrecordedAbsent}>
            <UserX aria-hidden className="size-4" /> Belum scan → Alpa
          </Button>
        ) : (
          <Button variant="glass" className="h-9 shrink-0 whitespace-nowrap rounded-xl px-3 text-sm" onClick={markAllPresent}>
            <CheckCheck aria-hidden className="size-4" /> Semua hadir
          </Button>
        )}
      </div>

      {result && <Alert type={result.type} className="mb-3">{result.message}</Alert>}

      <ul className="space-y-2.5">
        {sheet.items.map((item, index) => {
          const d = draft[item.student_id];
          const isChanged = changed.includes(item);
          const notifiable = NOTIFIABLE.includes(d.status);
          return (
            <li key={item.student_id}
              className={cn('glass rounded-3xl p-3.5 transition', isChanged && 'ring-2 ring-sky-400/50')}>
              <div className="mb-2.5 flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/10 text-xs font-semibold text-white/70">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{item.student_name}</p>
                  <p className="text-xs text-white/50">NIS {item.nis}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {!item.status && <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">Baru</span>}
                  {item.method === 'qr' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200"
                      title={`Scan QR, ${Math.round(item.distance_m)} m dari sekolah`}>
                      <QrCode aria-hidden className="size-3" />
                      {new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(item.checked_in_at))}
                    </span>
                  )}
                  {item.parent_notified_at && item.status === d.status && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                      <MessageCircle aria-hidden className="size-3" /> WA terkirim
                    </span>
                  )}
                </div>
              </div>

              <StatusPicker name={item.student_name} value={d.status} onChange={(status) => update(item.student_id, { status })} />

              {d.status !== 'hadir' && (
                <input
                  type="text"
                  value={d.note}
                  maxLength={255}
                  onChange={(e) => update(item.student_id, { note: e.target.value })}
                  placeholder={`Catatan ${STATUS_BY_KEY[d.status].label.toLowerCase()} (opsional)`}
                  aria-label={`Catatan untuk ${item.student_name}`}
                  className="mt-2.5 h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                />
              )}
              {notifiable && isChanged && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-fuchsia-200">
                  <MessageCircle aria-hidden className="size-3.5" /> Orang tua akan diberi tahu via WhatsApp
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {/* Tombol simpan melayang di bawah */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-brand-900/80 px-4 pt-3 backdrop-blur-xl">
        <div className="mx-auto max-w-2xl">
          {willNotify > 0 && (
            <p className="mb-2 text-center text-xs text-white/60">{willNotify} orang tua akan menerima WhatsApp</p>
          )}
          <Button className="w-full" onClick={() => mutation.mutate()} loading={mutation.isPending} disabled={!changed.length}>
            <Save aria-hidden className="size-4" />
            {changed.length ? `Simpan ${changed.length} presensi` : 'Semua presensi tersimpan'}
          </Button>
        </div>
      </div>
    </div>
  );
}
