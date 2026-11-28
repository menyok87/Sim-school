/**
 * Riwayat & rekap presensi bulanan.
 *  - Siswa      : riwayat dirinya sendiri (student_id dari profil login).
 *  - Orang tua  : pilih anak (jika lebih dari satu) lewat chip di atas.
 * Backend tetap memverifikasi hak akses (siswa hanya miliknya, orang tua hanya anaknya).
 */
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { CalendarCheck2 } from 'lucide-react';
import { useAuthStore } from '../../auth/store';
import { attendanceKeys, fetchStudentHistory } from '../api';
import { ATTENDANCE_STATUSES, STATUS_BY_KEY } from '../../../constants/attendanceStatus';
import { formatDate, formatMonth, formatTime, monthRange, thisMonthWIB } from '../../../lib/date';
import { cn } from '../../../lib/cn';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Spinner } from '../../../components/ui/Spinner';
import { Alert } from '../../../components/ui/Alert';

function StatusBadge({ status }) {
  const s = STATUS_BY_KEY[status];
  return <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', s.soft)}>{s.label}</span>;
}

/** Kelompokkan item per tanggal (data dari server sudah terurut terbaru dulu) */
function groupByDate(items) {
  const groups = new Map();
  for (const it of items) {
    if (!groups.has(it.attendance_date)) groups.set(it.attendance_date, []);
    groups.get(it.attendance_date).push(it);
  }
  return [...groups.entries()];
}

export default function AttendanceHistoryPage() {
  const user = useAuthStore((s) => s.user);
  const [params, setParams] = useSearchParams();

  const children = user.role === 'orang_tua' ? user.profile?.children ?? [] : [];
  const studentId = user.role === 'siswa'
    ? user.profile?.student_id
    : Number(params.get('anak')) || children[0]?.student_id;

  const month = params.get('bulan') ?? thisMonthWIB();
  const { from, to } = monthRange(month);
  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const { data, isPending, error } = useQuery({
    queryKey: attendanceKeys.history(studentId, from, to),
    queryFn: () => fetchStudentHistory(studentId, { from, to }),
    enabled: Boolean(studentId) && from <= to,
  });

  if (!studentId) {
    return (
      <Alert type="info">
        {user.role === 'orang_tua'
          ? 'Akun Anda belum terhubung dengan data siswa. Silakan hubungi admin sekolah.'
          : 'Data siswa untuk akun ini belum tersedia. Silakan hubungi admin sekolah.'}
      </Alert>
    );
  }

  const summary = Object.fromEntries((data?.summary ?? []).map((s) => [s.status, s.total]));
  const total = data?.items.length ?? 0;
  const present = (summary.hadir ?? 0) + (summary.terlambat ?? 0);
  const rate = total ? Math.round((present / total) * 100) : null;

  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">{user.role === 'orang_tua' ? 'Presensi Anak' : 'Presensi Saya'}</h1>

      {children.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Pilih anak">
          {children.map((c) => (
            <button key={c.student_id} type="button" role="tab" aria-selected={c.student_id === studentId}
              onClick={() => setParam('anak', c.student_id)}
              className={cn(
                'shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition',
                c.student_id === studentId ? 'bg-sky-400/30 text-white' : 'bg-white/10 text-white/60 hover:bg-white/15',
              )}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      <label className="glass flex items-center justify-between gap-3 rounded-3xl px-5 py-3">
        <span className="text-sm text-white/60">Bulan</span>
        <span className="relative font-semibold">
          {formatMonth(month)}
          <input type="month" value={month} max={thisMonthWIB()} aria-label="Pilih bulan"
            onChange={(e) => e.target.value && setParam('bulan', e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0" />
        </span>
      </label>

      {isPending && <div className="grid place-items-center py-10"><Spinner className="size-7" /></div>}
      {error && <Alert type="error">{error.message}</Alert>}

      {data && (
        <>
          <GlassCard className="p-5">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm text-white/60">{data.student.name}</p>
                <p className="text-sm text-white/40">Tingkat kehadiran</p>
              </div>
              <p className="text-4xl font-bold">{rate === null ? '–' : `${rate}%`}</p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" aria-hidden>
              <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400" style={{ width: `${rate ?? 0}%` }} />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {ATTENDANCE_STATUSES.map((s) => (
                <div key={s.key} className={cn('rounded-2xl px-3 py-2', s.soft)}>
                  <p className="text-lg font-bold leading-tight">{summary[s.key] ?? 0}</p>
                  <p className="text-xs opacity-80">{s.label}</p>
                </div>
              ))}
            </div>
          </GlassCard>

          {total === 0 ? (
            <GlassCard className="flex flex-col items-center gap-3 px-6 py-10 text-center">
              <CalendarCheck2 aria-hidden className="size-10 text-white/40" />
              <p className="font-semibold">Belum ada catatan presensi</p>
              <p className="text-sm text-white/50">di bulan {formatMonth(month)}</p>
            </GlassCard>
          ) : (
            <ul className="space-y-3">
              {groupByDate(data.items).map(([day, items]) => (
                <li key={day}>
                  <GlassCard className="p-4">
                    <p className="mb-2 text-sm font-semibold text-white/70">{formatDate(day)}</p>
                    <ul className="divide-y divide-white/10">
                      {items.map((it) => (
                        <li key={it.id} className="flex items-center gap-3 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{it.subject_name}</p>
                            <p className="text-xs text-white/50">
                              {formatTime(it.start_time)}–{formatTime(it.end_time)}
                              {it.note && <span> · {it.note}</span>}
                            </p>
                          </div>
                          <StatusBadge status={it.status} />
                        </li>
                      ))}
                    </ul>
                  </GlassCard>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
