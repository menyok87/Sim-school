/**
 * Nilai satu kelas + mapel (guru/admin).
 *  - Tab "Penilaian": daftar penilaian + statistik, tombol buat penilaian baru.
 *  - Tab "Rekap"    : matriks siswa × penilaian, nilai akhir, predikat, unduh CSV (Excel).
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ChevronRight, ClipboardList, Download, Plus } from 'lucide-react';
import {
  createAssessment, downloadRecapCsv, fetchAssessments, fetchRecap, gradeKeys,
} from '../api';
import { AssessmentForm } from '../components/AssessmentForm';
import { PredicateBadge } from '../components/PredicateBadge';
import { formatScore } from '../../../lib/score';
import { formatShortDate } from '../../../lib/money';
import { cn } from '../../../lib/cn';
import { Alert } from '../../../components/ui/Alert';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Button } from '../../../components/ui/Button';
import { GlassCard } from '../../../components/ui/GlassCard';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Spinner } from '../../../components/ui/Spinner';

export default function ClassSubjectPage() {
  const { classId, subjectId } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'rekap' ? 'rekap' : 'penilaian';

  const { data, isPending, error } = useQuery({
    queryKey: gradeKeys.assessments(classId, subjectId),
    queryFn: () => fetchAssessments(classId, subjectId),
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader
        title={data ? data.subject_name : 'Nilai'}
        subtitle={data ? `${data.class_name} · KKM ${data.kkm}` : undefined}
        backTo="/nilai"
      />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-4 py-4 pb-28">
        <div className="glass flex rounded-2xl p-1" role="tablist">
          {[['penilaian', 'Penilaian'], ['rekap', 'Rekap nilai']].map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key}
              onClick={() => setParams({ tab: key }, { replace: true })}
              className={cn('h-10 flex-1 rounded-xl text-sm font-semibold transition',
                tab === key ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white')}>
              {label}
            </button>
          ))}
        </div>

        {isPending && <div className="grid place-items-center py-10"><Spinner className="size-7" /></div>}
        {error && <Alert type="error">{error.message}</Alert>}
        {data && tab === 'penilaian' && <AssessmentList data={data} classId={classId} subjectId={subjectId} />}
        {data && tab === 'rekap' && <Recap classId={classId} subjectId={subjectId} />}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
function AssessmentList({ data, classId, subjectId }) {
  const [showCreate, setShowCreate] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const create = useMutation({
    mutationFn: (values) => createAssessment({ ...values, class_id: Number(classId), subject_id: Number(subjectId) }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['grades'] });
      // Langsung ke lembar input nilai penilaian baru
      navigate(`/nilai/penilaian/${created.assessment.id}`);
    },
  });

  return (
    <>
      {data.items.length === 0 ? (
        <GlassCard className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <ClipboardList aria-hidden className="size-10 text-white/40" />
          <p className="font-semibold">Belum ada penilaian</p>
          <p className="text-sm text-white/50">Buat penilaian pertama, lalu isi nilai {data.total_students} siswa.</p>
        </GlassCard>
      ) : (
        <ul className="space-y-3">
          {data.items.map((a) => {
            const complete = a.graded >= data.total_students && data.total_students > 0;
            return (
              <li key={a.id}>
                <Link to={`/nilai/penilaian/${a.id}`}
                  className="glass flex items-center gap-3 rounded-3xl p-4 transition hover:bg-white/15 active:scale-[0.99]">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-sky-200">{a.type_label}</span>
                      <span className="text-xs text-white/50">{formatShortDate(a.assessed_at)} · bobot {formatScore(a.weight)}</span>
                    </p>
                    <p className="mt-1 font-semibold leading-tight">{a.title}</p>
                    <p className="mt-1 text-xs text-white/60">
                      Rata-rata <b className="text-white">{formatScore(a.average)}</b>
                      {a.below_kkm > 0 && <span className="text-rose-200"> · {a.below_kkm} di bawah KKM</span>}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold',
                      complete ? 'bg-emerald-400/20 text-emerald-200' : 'bg-amber-400/20 text-amber-200')}>
                      {a.graded}/{data.total_students}
                    </span>
                    <ChevronRight aria-hidden className="size-5 text-white/40" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* Floating action button ala Flutter */}
      <button type="button" onClick={() => setShowCreate(true)}
        className="pb-safe fixed bottom-6 right-5 z-20 flex h-14 items-center gap-2 rounded-2xl bg-gradient-to-r from-brand-500 to-sky-500 px-5 font-semibold shadow-xl shadow-black/40 transition active:scale-95">
        <Plus aria-hidden className="size-5" /> Penilaian baru
      </button>

      {showCreate && (
        <BottomSheet title="Penilaian baru" onClose={() => setShowCreate(false)}>
          <AssessmentForm submitLabel="Buat & isi nilai" onSubmit={(v) => create.mutateAsync(v)} />
        </BottomSheet>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
function Recap({ classId, subjectId }) {
  const [downloadError, setDownloadError] = useState(null);
  const { data, isPending, error } = useQuery({
    queryKey: gradeKeys.recap(classId, subjectId),
    queryFn: () => fetchRecap(classId, subjectId),
  });
  const download = useMutation({
    mutationFn: () => downloadRecapCsv(classId, subjectId),
    onError: (err) => setDownloadError(err.message),
  });

  if (isPending) return <div className="grid place-items-center py-10"><Spinner className="size-7" /></div>;
  if (error) return <Alert type="error">{error.message}</Alert>;

  const s = data.summary;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2 text-center">
        {[['Rata-rata', formatScore(s.average)], ['Tertinggi', formatScore(s.highest)],
          ['Terendah', formatScore(s.lowest)], ['< KKM', s.below_kkm]].map(([label, value]) => (
          <GlassCard key={label} className="px-1 py-3">
            <p className="text-lg font-bold">{value}</p>
            <p className="text-[11px] text-white/50">{label}</p>
          </GlassCard>
        ))}
      </div>

      {data.assessments.length === 0 ? (
        <Alert type="info">Belum ada penilaian untuk direkap.</Alert>
      ) : (
        <>
        {data.assessments.length > 1 && (
          <p className="text-right text-xs text-white/40">Geser tabel ke kiri untuk melihat semua penilaian →</p>
        )}
        <div className="glass overflow-x-auto rounded-3xl">
          <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-left text-xs text-white/60">
                <th className="sticky left-0 z-10 bg-brand-900/95 px-4 py-3 font-semibold">Siswa</th>
                <th className="px-3 py-3 text-center font-semibold text-white">Akhir</th>
                <th className="border-r border-white/10 px-3 py-3 text-center font-semibold">Predikat</th>
                {data.assessments.map((a) => (
                  <th key={a.id} className="px-3 py-3 text-center font-semibold" title={`${a.title} · bobot ${a.weight}`}>
                    <span className="block max-w-24 truncate">{a.title}</span>
                    <span className="font-normal text-white/40">{a.type_label} · ×{formatScore(a.weight)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.student_id} className="border-t border-white/10">
                  <th scope="row" className="sticky left-0 z-10 max-w-40 truncate border-t border-white/10 bg-brand-900/95 px-4 py-2.5 text-left font-medium">
                    {r.student_name}
                  </th>
                  <td className={cn('border-t border-white/10 px-3 py-2.5 text-center font-bold tabular-nums',
                    r.final_score !== null && r.final_score < data.kkm && 'text-rose-300')}>
                    {formatScore(r.final_score)}
                  </td>
                  <td className="border-r border-t border-white/10 px-3 py-2.5 text-center"><PredicateBadge predicate={r.predicate} /></td>
                  {r.scores.map((v, i) => (
                    <td key={data.assessments[i].id}
                      className={cn('border-t border-white/10 px-3 py-2.5 text-center tabular-nums',
                        v === null ? 'text-white/30' : v < data.kkm ? 'text-rose-300' : '')}>
                      {formatScore(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      <p className="text-xs text-white/50">
        Nilai akhir = rata-rata berbobot dari penilaian yang sudah dinilai. Predikat: D di bawah KKM {data.kkm};
        rentang KKM–100 dibagi tiga untuk C, B, A.
      </p>
      {downloadError && <Alert type="error">{downloadError}</Alert>}
      <Button variant="glass" className="w-full" loading={download.isPending} onClick={() => download.mutate()}
        disabled={!data.assessments.length}>
        <Download aria-hidden className="size-4" /> Unduh rekap (Excel/CSV)
      </Button>
    </div>
  );
}
