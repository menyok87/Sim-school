/**
 * Form penilaian (buat & ubah). Bobot otomatis mengikuti jenis penilaian,
 * kecuali guru sudah mengubah bobot secara manual.
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { GRADE_TYPES, GRADE_TYPE_BY_KEY } from '../../../constants/gradeTypes';
import { todayWIB } from '../../../lib/date';
import { cn } from '../../../lib/cn';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';

const schema = z.object({
  type: z.enum(GRADE_TYPES.map((t) => t.key), { error: 'Pilih jenis penilaian' }),
  title: z.string().trim().min(2, 'Judul minimal 2 karakter').max(100, 'Maksimal 100 karakter'),
  assessed_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pilih tanggal')
    .refine((d) => d <= todayWIB(), 'Tanggal tidak boleh di masa depan'),
  weight: z.coerce.number({ error: 'Bobot harus angka' }).positive('Bobot harus lebih dari 0').max(100, 'Maksimal 100'),
});

export function AssessmentForm({ initial, submitLabel, onSubmit }) {
  const [serverError, setServerError] = useState(null);
  const [weightTouched, setWeightTouched] = useState(Boolean(initial));
  const {
    register, handleSubmit, watch, setValue, formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: initial ?? { type: 'tugas', title: '', assessed_at: todayWIB(), weight: 1 },
  });
  const type = watch('type');

  const pickType = (key) => {
    setValue('type', key, { shouldValidate: true });
    if (!weightTouched) setValue('weight', GRADE_TYPE_BY_KEY[key].weight);
  };

  const submit = async (values) => {
    setServerError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
      {serverError && <Alert type="error">{serverError}</Alert>}

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-white/80">Jenis penilaian</legend>
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup">
          {GRADE_TYPES.map((t) => (
            <button key={t.key} type="button" role="radio" aria-checked={type === t.key} onClick={() => pickType(t.key)}
              className={cn('h-10 rounded-xl px-1 text-xs font-semibold transition',
                type === t.key ? 'bg-sky-500 text-white' : 'bg-white/10 text-white/70 hover:bg-white/15')}>
              {t.short ?? t.label}
            </button>
          ))}
        </div>
      </fieldset>

      <Input label="Judul" placeholder="contoh: UH 2 - Determinan" error={errors.title?.message} {...register('title')} />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Tanggal" type="date" max={todayWIB()} error={errors.assessed_at?.message} {...register('assessed_at')} />
        <Input label="Bobot" type="number" inputMode="decimal" step="0.5" min="0.5" error={errors.weight?.message}
          {...register('weight', { onChange: () => setWeightTouched(true) })} />
      </div>
      <p className="text-xs text-white/50">
        Nilai akhir = rata-rata berbobot. Bobot bawaan: Tugas/Kuis 1, UH/Praktik/Proyek 2, UTS 3, UAS 4.
      </p>
      <Button type="submit" className="w-full" loading={isSubmitting}>{submitLabel}</Button>
    </form>
  );
}
