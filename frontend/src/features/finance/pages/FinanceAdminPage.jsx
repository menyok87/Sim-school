/**
 * Keuangan (admin): ringkasan, filter, daftar tagihan semua siswa,
 * dan pembuatan tagihan SPP bulanan sekaligus.
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CalendarPlus, ChevronRight, Search, X } from 'lucide-react';
import { fetchInvoices, financeKeys, generateSpp } from '../api';
import { InvoiceStatusBadge } from '../components/InvoiceStatusBadge';
import { formatRupiah } from '../../../lib/money';
import { formatMonth, thisMonthWIB } from '../../../lib/date';
import { cn } from '../../../lib/cn';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Input } from '../../../components/ui/Input';
import { Spinner } from '../../../components/ui/Spinner';

const STATUS_FILTERS = [
  { key: '', label: 'Semua' },
  { key: 'outstanding', label: 'Belum lunas' },
  { key: 'paid', label: 'Lunas' },
];

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export default function FinanceAdminPage() {
  const [params, setParams] = useSearchParams();
  const month = params.get('bulan') ?? thisMonthWIB();
  const status = params.get('status') ?? '';
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search.trim());
  const [showGenerate, setShowGenerate] = useState(false);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const [year, mon] = month.split('-').map(Number);
  const query = {
    year, month: mon, status: status || undefined, search: debouncedSearch || undefined, per_page: 100,
  };
  const { data, isPending, error } = useQuery({
    queryKey: financeKeys.invoices(query),
    queryFn: () => fetchInvoices(query),
    placeholderData: (prev) => prev, // tetap tampilkan data lama saat filter berubah
  });
  const s = data?.summary;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 px-1">
        <h1 className="text-2xl font-bold">Keuangan</h1>
        <Button className="h-10 rounded-xl px-3 text-sm" onClick={() => setShowGenerate(true)}>
          <CalendarPlus aria-hidden className="size-4" /> Buat SPP
        </Button>
      </div>

      <label className="glass flex items-center justify-between gap-3 rounded-3xl px-5 py-3">
        <span className="text-sm text-white/60">Periode</span>
        <span className="relative font-semibold">
          {formatMonth(month)}
          <input type="month" value={month} aria-label="Pilih periode"
            onChange={(e) => e.target.value && setParam('bulan', e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0" />
        </span>
      </label>

      <div className="grid grid-cols-3 gap-2">
        {[
          ['Tunggakan', s ? formatRupiah(s.total_outstanding) : '…', 'text-rose-200'],
          ['Belum lunas', s ? `${s.count_outstanding} siswa` : '…', 'text-amber-200'],
          ['Terbayar', s ? formatRupiah(s.total_paid) : '…', 'text-emerald-200'],
        ].map(([label, value, color]) => (
          <GlassCard key={label} className="p-3">
            <p className="text-[11px] text-white/50">{label}</p>
            <p className={cn('mt-0.5 truncate text-sm font-bold', color)} title={value}>{value}</p>
          </GlassCard>
        ))}
      </div>

      <div className="flex gap-2">
        {STATUS_FILTERS.map((f) => (
          <button key={f.key} type="button" onClick={() => setParam('status', f.key)}
            className={cn('rounded-full px-4 py-2 text-sm font-semibold transition',
              status === f.key ? 'bg-sky-400/30 text-white' : 'bg-white/10 text-white/60 hover:bg-white/15')}>
            {f.label}
          </button>
        ))}
      </div>

      <Input icon={Search} placeholder="Cari nama siswa, NIS, atau no. tagihan" value={search}
        onChange={(e) => setSearch(e.target.value)} aria-label="Cari tagihan"
        trailing={search && (
          <button type="button" onClick={() => setSearch('')} aria-label="Hapus pencarian" className="text-white/50 hover:text-white">
            <X className="size-4" />
          </button>
        )} />

      {isPending && <div className="grid place-items-center py-10"><Spinner className="size-7" /></div>}
      {error && <Alert type="error">{error.message}</Alert>}
      {data && data.items.length === 0 && (
        <GlassCard className="px-6 py-10 text-center text-sm text-white/60">
          Tidak ada tagihan untuk filter ini. Gunakan <b>Buat SPP</b> untuk membuat tagihan periode {formatMonth(month)}.
        </GlassCard>
      )}

      <ul className="glass divide-y divide-white/10 overflow-hidden rounded-3xl">
        {data?.items.map((inv) => (
          <li key={inv.id}>
            <Link to={`/tagihan/${inv.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{inv.student_name}</p>
                <p className="truncate text-xs text-white/50">{inv.class_name ?? '-'} · NIS {inv.nis} · {inv.title}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold">{formatRupiah(inv.status === 'paid' ? inv.amount_paid : inv.outstanding)}</p>
                <InvoiceStatusBadge invoice={inv} className="mt-1" />
              </div>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-white/30" />
            </Link>
          </li>
        ))}
      </ul>
      {data && data.items.length > 0 && (
        <p className="text-center text-xs text-white/40">Menampilkan {data.items.length} dari {data.meta.total} tagihan</p>
      )}

      {showGenerate && <GenerateSppSheet defaultMonth={month} onClose={() => setShowGenerate(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom sheet: buat tagihan SPP satu periode
// ---------------------------------------------------------------------------
const generateSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, 'Pilih periode'),
  amount: z.coerce.number({ error: 'Nominal wajib diisi' }).int('Nominal harus bilangan bulat').min(1000, 'Minimal Rp1.000'),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pilih tanggal jatuh tempo'),
});

function GenerateSppSheet({ defaultMonth, onClose }) {
  const queryClient = useQueryClient();
  const [result, setResult] = useState(null);
  const { register, handleSubmit, watch, formState: { errors } } = useForm({
    resolver: zodResolver(generateSchema),
    defaultValues: { period: defaultMonth, amount: 350000, due_date: `${defaultMonth}-10` },
  });
  const period = watch('period');

  const mutation = useMutation({
    mutationFn: ({ period: p, amount, due_date: dueDate }) => {
      const [y, m] = p.split('-').map(Number);
      return generateSpp({ period_year: y, period_month: m, amount, due_date: dueDate });
    },
    onSuccess: (body) => {
      setResult({ type: 'success', message: body.message });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: (err) => setResult({ type: 'error', message: err.message }),
  });

  // Tutup dengan tombol Escape
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="gen-title"
        className="pb-safe w-full max-w-md rounded-t-[2rem] border border-white/15 bg-brand-900/95 p-6 sm:rounded-[2rem]"
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 id="gen-title" className="text-lg font-bold">Buat tagihan SPP</h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-9 place-items-center rounded-full hover:bg-white/10">
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate className="space-y-4">
          {result && <Alert type={result.type}>{result.message}</Alert>}
          <Input label={`Periode${period ? ` (${formatMonth(period)})` : ''}`} type="month" error={errors.period?.message} {...register('period')} />
          <Input label="Nominal per siswa (Rp)" type="number" inputMode="numeric" min={1000} step={1000}
            error={errors.amount?.message} {...register('amount')} />
          <Input label="Jatuh tempo" type="date" error={errors.due_date?.message} {...register('due_date')} />
          <p className="text-xs text-white/50">
            Tagihan dibuat untuk semua siswa aktif. Siswa yang sudah punya tagihan SPP periode ini dilewati,
            jadi aman dijalankan ulang.
          </p>
          <Button type="submit" className="w-full" loading={mutation.isPending}>Buat tagihan</Button>
        </form>
      </div>
    </div>
  );
}
