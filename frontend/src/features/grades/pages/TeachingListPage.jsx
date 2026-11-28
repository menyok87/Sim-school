/**
 * "Input Nilai" (guru/admin): kelas + mapel yang diampu, diambil dari jadwal.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { BookOpenCheck, ChevronRight, Users } from 'lucide-react';
import { fetchTeaching, gradeKeys } from '../api';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Spinner } from '../../../components/ui/Spinner';
import { Alert } from '../../../components/ui/Alert';

export default function TeachingListPage() {
  const { data, isPending, error } = useQuery({ queryKey: gradeKeys.teaching, queryFn: fetchTeaching });

  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">Input Nilai</h1>
      {isPending && <div className="grid place-items-center py-10"><Spinner className="size-7" /></div>}
      {error && <Alert type="error">{error.message}</Alert>}
      {data && data.items.length === 0 && (
        <GlassCard className="px-6 py-10 text-center text-sm text-white/60">
          Belum ada kelas yang Anda ampu pada tahun ajaran aktif. Kelas muncul di sini setelah jadwal mengajar diatur admin.
        </GlassCard>
      )}
      <ul className="space-y-3">
        {data?.items.map((t) => (
          <li key={`${t.class_id}-${t.subject_id}`}>
            <Link to={`/nilai/${t.class_id}/${t.subject_id}`}
              className="glass flex items-center gap-4 rounded-3xl p-4 transition hover:bg-white/15 active:scale-[0.99]">
              <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500/60 to-sky-500/60">
                <BookOpenCheck aria-hidden className="size-6" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-tight">{t.subject_name}</p>
                <p className="text-sm text-white/70">{t.class_name}</p>
                <p className="mt-1 flex items-center gap-3 text-xs text-white/50">
                  <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-3" />{t.total_students} siswa</span>
                  <span>{t.total_assessments} penilaian</span>
                  <span>KKM {t.kkm}</span>
                </p>
              </div>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-white/40" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
