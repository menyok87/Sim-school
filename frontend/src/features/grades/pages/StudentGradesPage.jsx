/**
 * Rapor nilai (siswa & orang tua): nilai akhir per mapel, predikat, ketuntasan,
 * dan rincian setiap penilaian. Orang tua memilih anak lewat chip (?anak=).
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { ChevronDown, GraduationCap } from 'lucide-react';
import { useAuthStore } from '../../auth/store';
import { fetchStudentReport, gradeKeys } from '../api';
import { PredicateBadge } from '../components/PredicateBadge';
import { formatScore } from '../../../lib/score';
import { formatShortDate } from '../../../lib/money';
import { cn } from '../../../lib/cn';
import { Alert } from '../../../components/ui/Alert';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Spinner } from '../../../components/ui/Spinner';

function SubjectCard({ subject }) {
  const [open, setOpen] = useState(false);
  const kkm = Number(subject.kkm);
  const pct = subject.final_score === null ? 0 : Math.min(100, subject.final_score);

  return (
    <GlassCard as="li" className="overflow-hidden">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="flex w-full items-center gap-4 p-4 text-left hover:bg-white/5">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">{subject.subject_name}</p>
          <p className="text-xs text-white/50">
            KKM {formatScore(kkm)} · {subject.assessments.length} penilaian
            {subject.missing > 0 && ` · ${subject.missing} belum dinilai`}
          </p>
          {/* Bar nilai dengan penanda KKM */}
          <div className="relative mt-2 h-1.5 rounded-full bg-white/10" aria-hidden>
            <div className={cn('h-full rounded-full', subject.predicate?.passed === false ? 'bg-rose-400' : 'bg-gradient-to-r from-emerald-400 to-sky-400')}
              style={{ width: `${pct}%` }} />
            <div className="absolute -top-1 h-3.5 w-0.5 bg-white/60" style={{ left: `${kkm}%` }} />
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className={cn('text-2xl font-bold tabular-nums', subject.predicate?.passed === false && 'text-rose-300')}>
            {formatScore(subject.final_score)}
          </p>
          <PredicateBadge predicate={subject.predicate} />
        </div>
        <ChevronDown aria-hidden className={cn('size-5 shrink-0 text-white/40 transition', open && 'rotate-180')} />
      </button>

      {open && (
        <ul className="divide-y divide-white/10 border-t border-white/10 px-4">
          {subject.assessments.map((as) => (
            <li key={as.id} className="flex items-center gap-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{as.title}</p>
                <p className="text-xs text-white/50">
                  {as.type_label} · {formatShortDate(as.assessed_at)} · bobot {formatScore(as.weight)}
                  {as.note && <span className="text-sky-200"> · {as.note}</span>}
                </p>
              </div>
              <span className={cn('shrink-0 text-base font-bold tabular-nums',
                as.score === null ? 'text-white/30' : Number(as.score) < kkm && 'text-rose-300')}>
                {as.score === null ? 'Belum' : formatScore(as.score)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}

export default function StudentGradesPage() {
  const user = useAuthStore((s) => s.user);
  const [params, setParams] = useSearchParams();
  const children = user.role === 'orang_tua' ? user.profile?.children ?? [] : [];
  const studentId = user.role === 'siswa'
    ? user.profile?.student_id
    : Number(params.get('anak')) || children[0]?.student_id;

  const { data, isPending, error } = useQuery({
    queryKey: gradeKeys.report(studentId),
    queryFn: () => fetchStudentReport(studentId),
    enabled: Boolean(studentId),
  });

  if (!studentId) {
    return <Alert type="info">Akun Anda belum terhubung dengan data siswa. Silakan hubungi admin sekolah.</Alert>;
  }

  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">{user.role === 'orang_tua' ? 'Nilai Anak' : 'Nilai Saya'}</h1>

      {children.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Pilih anak">
          {children.map((c) => (
            <button key={c.student_id} type="button" role="tab" aria-selected={c.student_id === studentId}
              onClick={() => setParams({ anak: c.student_id }, { replace: true })}
              className={cn('shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition',
                c.student_id === studentId ? 'bg-sky-400/30 text-white' : 'bg-white/10 text-white/60 hover:bg-white/15')}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {isPending && <div className="grid place-items-center py-10"><Spinner className="size-7" /></div>}
      {error && <Alert type="error">{error.message}</Alert>}

      {data && (
        <>
          <GlassCard className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="text-sm text-white/60">{data.student.name}</p>
              <p className="text-sm text-white/40">Rata-rata semua mapel</p>
              {data.below_kkm > 0
                ? <p className="mt-1 text-sm text-rose-200">{data.below_kkm} mapel di bawah KKM</p>
                : data.subjects.length > 0 && <p className="mt-1 text-sm text-emerald-200">Semua mapel tuntas</p>}
            </div>
            <p className="text-4xl font-bold tabular-nums">{formatScore(data.overall_average)}</p>
          </GlassCard>

          {data.subjects.length === 0 ? (
            <GlassCard className="flex flex-col items-center gap-3 px-6 py-10 text-center">
              <GraduationCap aria-hidden className="size-10 text-white/40" />
              <p className="font-semibold">Belum ada nilai</p>
              <p className="text-sm text-white/50">Nilai akan muncul setelah guru menginput penilaian.</p>
            </GlassCard>
          ) : (
            <ul className="space-y-3">
              {data.subjects.map((s) => <SubjectCard key={s.subject_id} subject={s} />)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
