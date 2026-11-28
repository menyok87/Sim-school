/**
 * "Isi Presensi" (guru/admin) — daftar jadwal pada tanggal terpilih beserta progres.
 * Tanggal disimpan di URL (?tanggal=) sehingga tombol Back kembali ke tanggal yang sama.
 */
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { CalendarX2, ChevronRight, MapPin, Users } from 'lucide-react';
import { attendanceKeys, fetchSchedules } from '../api';
import { DateNavigator } from '../components/DateNavigator';
import { formatTime, todayWIB } from '../../../lib/date';
import { cn } from '../../../lib/cn';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Spinner } from '../../../components/ui/Spinner';
import { Alert } from '../../../components/ui/Alert';

function ProgressBadge({ recorded, total }) {
  if (total === 0) return <span className="text-xs text-white/40">Tidak ada siswa</span>;
  const done = recorded >= total;
  return (
    <span className={cn(
      'rounded-full px-2.5 py-1 text-xs font-semibold',
      done ? 'bg-emerald-400/20 text-emerald-200' : recorded ? 'bg-amber-400/20 text-amber-200' : 'bg-white/10 text-white/60',
    )}
    >
      {done ? 'Selesai' : recorded ? `${recorded}/${total} terisi` : 'Belum diisi'}
    </span>
  );
}

export default function ScheduleListPage() {
  const [params, setParams] = useSearchParams();
  const date = params.get('tanggal') ?? todayWIB();
  const setDate = (d) => setParams({ tanggal: d }, { replace: true });

  const { data, isPending, error } = useQuery({
    queryKey: attendanceKeys.schedules(date),
    queryFn: () => fetchSchedules(date),
  });

  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">Isi Presensi</h1>
      <DateNavigator value={date} onChange={setDate} />

      {isPending && <div className="grid place-items-center py-10"><Spinner className="size-7" /></div>}
      {error && <Alert type="error">{error.message}</Alert>}

      {data && data.items.length === 0 && (
        <GlassCard className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <CalendarX2 aria-hidden className="size-10 text-white/40" />
          <p className="font-semibold">Tidak ada jadwal mengajar</p>
          <p className="text-sm text-white/50">Pilih tanggal lain untuk mengisi presensi.</p>
        </GlassCard>
      )}

      <ul className="space-y-3">
        {data?.items.map((s) => (
          <li key={s.id}>
            <Link
              to={`/presensi/${s.id}?tanggal=${date}`}
              className="glass flex items-center gap-4 rounded-3xl p-4 transition hover:bg-white/15 active:scale-[0.99]"
            >
              <div className="grid w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500/60 to-sky-500/60 py-2 text-center">
                <span className="text-lg font-bold leading-tight">{formatTime(s.start_time)}</span>
                <span className="text-[11px] text-white/70">s.d. {formatTime(s.end_time)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{s.subject_name}</p>
                <p className="truncate text-sm text-white/70">{s.class_name}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/50">
                  {s.room && <span className="inline-flex items-center gap-1"><MapPin aria-hidden className="size-3" />{s.room}</span>}
                  <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-3" />{s.total_students} siswa</span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <ProgressBadge recorded={s.recorded} total={s.total_students} />
                <ChevronRight aria-hidden className="size-5 text-white/40" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
