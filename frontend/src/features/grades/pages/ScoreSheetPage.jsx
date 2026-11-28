/**
 * Lembar input nilai satu penilaian (guru/admin).
 *
 *  - Ketik nilai lalu tekan Enter / "Berikutnya" di keyboard HP -> pindah ke siswa berikutnya.
 *  - Koma atau titik desimal diterima ("72,5" = "72.5"); mengosongkan kolom = menghapus nilai.
 *  - Nilai di bawah KKM langsung berwarna merah; statistik ikut berubah saat mengetik.
 *  - Yang dikirim hanya baris yang berubah; ada konfirmasi bila keluar sebelum menyimpan.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useBlocker, useNavigate, useParams } from 'react-router';
import { MessageSquarePlus, Pencil, Save, Trash2 } from 'lucide-react';
import {
  deleteAssessment, fetchAssessment, gradeKeys, saveScores, updateAssessment,
} from '../api';
import { AssessmentForm } from '../components/AssessmentForm';
import { formatScore, parseScore, scoreToInput } from '../../../lib/score';
import { formatShortDate } from '../../../lib/money';
import { cn } from '../../../lib/cn';
import { Alert } from '../../../components/ui/Alert';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Button } from '../../../components/ui/Button';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Spinner } from '../../../components/ui/Spinner';

export default function ScoreSheetPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [result, setResult] = useState(null);
  const [showEdit, setShowEdit] = useState(false);

  const { data, isPending, error, dataUpdatedAt } = useQuery({
    queryKey: gradeKeys.assessment(id),
    queryFn: () => fetchAssessment(id),
  });
  const a = data?.assessment;
  const backTo = a ? `/nilai/${a.class_id}/${a.subject_id}` : '/nilai';

  const edit = useMutation({
    mutationFn: (values) => updateAssessment(id, values),
    onSuccess: (updated) => {
      queryClient.setQueryData(gradeKeys.assessment(id), updated);
      queryClient.invalidateQueries({ queryKey: ['grades'] });
      setShowEdit(false);
    },
  });

  const remove = useMutation({
    mutationFn: () => deleteAssessment(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grades'] });
      navigate(backTo, { replace: true });
    },
    onError: (err) => setResult({ type: 'error', message: err.message }),
  });

  const confirmDelete = () => {
    // eslint-disable-next-line no-alert
    if (window.confirm(`Hapus penilaian "${a.title}" beserta seluruh nilainya? Tindakan ini tidak dapat dibatalkan.`)) {
      remove.mutate();
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader
        title={a?.title ?? 'Input nilai'}
        subtitle={a ? `${a.subject_name} · ${a.class_name} · ${a.type_label}` : undefined}
        backTo={backTo}
        action={a && (
          <div className="flex shrink-0">
            <button type="button" onClick={() => setShowEdit(true)} aria-label="Ubah penilaian"
              className="grid size-10 place-items-center rounded-full hover:bg-white/10"><Pencil className="size-4" /></button>
            <button type="button" onClick={confirmDelete} aria-label="Hapus penilaian" disabled={remove.isPending}
              className="grid size-10 place-items-center rounded-full text-rose-200 hover:bg-rose-500/20"><Trash2 className="size-4" /></button>
          </div>
        )}
      />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4">
        {isPending && <div className="grid place-items-center py-16"><Spinner className="size-8" /></div>}
        {error && <Alert type="error">{error.message}</Alert>}
        {data && (
          <ScoreForm key={dataUpdatedAt} data={data} assessmentId={id} result={result} setResult={setResult} />
        )}
      </main>

      {showEdit && a && (
        <BottomSheet title="Ubah penilaian" onClose={() => setShowEdit(false)}>
          <AssessmentForm
            initial={{ type: a.type, title: a.title, assessed_at: a.assessed_at, weight: Number(a.weight) }}
            submitLabel="Simpan perubahan"
            onSubmit={(v) => edit.mutateAsync(v)}
          />
        </BottomSheet>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
function ScoreForm({ data, assessmentId, result, setResult }) {
  const queryClient = useQueryClient();
  const { assessment: a, items } = data;
  const kkm = Number(a.kkm);
  const inputRefs = useRef([]);

  const [draft, setDraft] = useState(() => Object.fromEntries(items.map((i) => [i.student_id, {
    text: scoreToInput(i.score), note: i.note ?? '', showNote: Boolean(i.note),
  }])));
  const [touched, setTouched] = useState(false);

  // Nilai hasil parsing per siswa + daftar perubahan
  const rows = useMemo(() => items.map((i) => {
    const d = draft[i.student_id];
    const value = parseScore(d.text);
    const savedScore = i.score === null ? null : Number(i.score);
    const changed = value !== undefined && (value !== savedScore || d.note.trim() !== (i.note ?? ''));
    return { ...i, ...d, value, invalid: value === undefined, changed };
  }), [items, draft]);

  const changes = rows.filter((r) => r.changed);
  const invalidCount = rows.filter((r) => r.invalid).length;
  const values = rows.map((r) => r.value).filter((v) => typeof v === 'number');
  const stats = {
    graded: values.length,
    average: values.length ? values.reduce((x, y) => x + y, 0) / values.length : null,
    highest: values.length ? Math.max(...values) : null,
    lowest: values.length ? Math.min(...values) : null,
    below: values.filter((v) => v < kkm).length,
  };

  const update = (studentId, patch) => {
    setTouched(true);
    setResult(null);
    setDraft((prev) => ({ ...prev, [studentId]: { ...prev[studentId], ...patch } }));
  };

  const save = useMutation({
    mutationFn: () => saveScores(assessmentId, changes.map((r) => ({
      student_id: r.student_id, score: r.value, note: r.note.trim() || null,
    }))),
    onSuccess: (body) => {
      setResult({ type: 'success', message: body.message });
      // Respons berisi lembar nilai terbaru -> form di-reset dengan data tersimpan
      const { saved, cleared, ...sheet } = body.data;
      queryClient.setQueryData(gradeKeys.assessment(assessmentId), sheet);
      queryClient.invalidateQueries({ queryKey: ['grades', 'assessments'] });
      queryClient.invalidateQueries({ queryKey: ['grades', 'recap'] });
    },
    onError: (err) => setResult({ type: 'error', message: err.message }),
  });

  // Peringatan sebelum meninggalkan halaman dengan nilai belum disimpan
  const hasUnsaved = touched && changes.length > 0 && !save.isPending;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => hasUnsaved && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    // eslint-disable-next-line no-alert
    if (window.confirm(`Ada ${changes.length} nilai yang belum disimpan. Tinggalkan halaman ini?`)) blocker.proceed();
    else blocker.reset();
  }, [blocker, changes.length]);
  useEffect(() => {
    if (!hasUnsaved) return undefined;
    const handler = (e) => e.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsaved]);

  const focusNext = (index) => {
    const next = inputRefs.current[index + 1];
    if (next) { next.focus(); next.select(); } else inputRefs.current[index]?.blur();
  };

  if (!items.length) return <Alert type="info">Belum ada siswa di kelas {a.class_name}.</Alert>;

  return (
    <div className="pb-32">
      <p className="mb-3 px-1 text-sm text-white/60">
        {formatShortDate(a.assessed_at)} · bobot {formatScore(a.weight)} · KKM {formatScore(kkm)}
      </p>

      <div className="glass mb-4 grid grid-cols-5 gap-1 rounded-3xl p-3 text-center">
        {[['Dinilai', `${stats.graded}/${items.length}`], ['Rata-rata', formatScore(stats.average === null ? null : Math.round(stats.average * 100) / 100)],
          ['Tertinggi', formatScore(stats.highest)], ['Terendah', formatScore(stats.lowest)], ['< KKM', stats.below]]
          .map(([label, value]) => (
            <div key={label}>
              <p className={cn('text-lg font-bold tabular-nums', label === '< KKM' && stats.below > 0 && 'text-rose-300')}>{value}</p>
              <p className="text-[10px] text-white/50">{label}</p>
            </div>
          ))}
      </div>

      {result && <Alert type={result.type} className="mb-3">{result.message}</Alert>}

      <ul className="space-y-2">
        {rows.map((r, index) => {
          const below = typeof r.value === 'number' && r.value < kkm;
          return (
            <li key={r.student_id} className={cn('glass rounded-2xl p-3 transition', r.changed && 'ring-2 ring-sky-400/50', r.invalid && 'ring-2 ring-rose-400/70')}>
              <div className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/10 text-xs font-semibold text-white/70">{index + 1}</span>
                <label htmlFor={`score-${r.student_id}`} className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.student_name}</span>
                  <span className="block text-xs text-white/50">NIS {r.nis}</span>
                </label>
                <button type="button" onClick={() => update(r.student_id, { showNote: !r.showNote })}
                  aria-label={`Catatan untuk ${r.student_name}`}
                  className={cn('grid size-9 shrink-0 place-items-center rounded-xl hover:bg-white/10', r.note ? 'text-sky-200' : 'text-white/40')}>
                  <MessageSquarePlus className="size-4" />
                </button>
                <input
                  id={`score-${r.student_id}`}
                  ref={(el) => { inputRefs.current[index] = el; }}
                  type="text"
                  inputMode="decimal"
                  enterKeyHint={index === rows.length - 1 ? 'done' : 'next'}
                  autoComplete="off"
                  placeholder="–"
                  value={r.text}
                  aria-label={`Nilai ${r.student_name}`}
                  aria-invalid={r.invalid}
                  onChange={(e) => update(r.student_id, { text: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); focusNext(index); } }}
                  onFocus={(e) => e.target.select()}
                  className={cn(
                    'h-12 w-20 shrink-0 rounded-xl border bg-white/5 text-center text-lg font-bold tabular-nums',
                    'focus:outline-none focus:ring-2',
                    r.invalid ? 'border-rose-400 text-rose-200 focus:ring-rose-400/40'
                      : below ? 'border-rose-400/40 text-rose-300 focus:ring-sky-400/40'
                        : 'border-white/15 focus:ring-sky-400/40',
                  )}
                />
              </div>
              {r.invalid && <p className="mt-1.5 text-right text-xs text-rose-300">Nilai 0–100, maks. 2 desimal</p>}
              {r.showNote && (
                <input type="text" value={r.note} maxLength={255} placeholder="Catatan (mis. remedial, susulan)"
                  aria-label={`Isi catatan untuk ${r.student_name}`}
                  onChange={(e) => update(r.student_id, { note: e.target.value })}
                  className="mt-2 h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-sky-400/40" />
              )}
            </li>
          );
        })}
      </ul>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-brand-900/80 px-4 pt-3 backdrop-blur-xl">
        <div className="mx-auto max-w-2xl">
          {invalidCount > 0 && <p className="mb-2 text-center text-xs text-rose-300">{invalidCount} nilai tidak valid — perbaiki sebelum menyimpan</p>}
          <Button className="w-full" onClick={() => save.mutate()} loading={save.isPending}
            disabled={!changes.length || invalidCount > 0}>
            <Save aria-hidden className="size-4" />
            {changes.length ? `Simpan ${changes.length} nilai` : 'Semua nilai tersimpan'}
          </Button>
        </div>
      </div>
    </div>
  );
}
