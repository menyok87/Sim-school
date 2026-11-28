/**
 * Tagihan (siswa & orang tua).
 *  - Kartu ringkasan total tunggakan.
 *  - Orang tua dengan beberapa anak memilih anak lewat chip (?anak=).
 *  - Tab "Belum lunas" / "Riwayat".
 */
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { ChevronRight, PartyPopper, Receipt } from 'lucide-react';
import { useAuthStore } from '../../auth/store';
import { fetchInvoices, financeKeys } from '../api';
import { InvoiceStatusBadge } from '../components/InvoiceStatusBadge';
import { formatRupiah, formatShortDate } from '../../../lib/money';
import { cn } from '../../../lib/cn';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Spinner } from '../../../components/ui/Spinner';
import { Alert } from '../../../components/ui/Alert';

const TABS = [
  { key: 'outstanding', label: 'Belum lunas' },
  { key: 'paid', label: 'Riwayat lunas' },
];

export default function InvoiceListPage() {
  const user = useAuthStore((s) => s.user);
  const [params, setParams] = useSearchParams();
  const children = user.role === 'orang_tua' ? user.profile?.children ?? [] : [];
  const studentId = user.role === 'orang_tua'
    ? Number(params.get('anak')) || children[0]?.student_id
    : undefined; // siswa: backend otomatis membatasi ke dirinya
  const tab = params.get('tab') === 'paid' ? 'paid' : 'outstanding';

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const query = { status: tab, student_id: studentId, per_page: 50 };
  const { data, isPending, error } = useQuery({
    queryKey: financeKeys.invoices(query),
    queryFn: () => fetchInvoices(query),
    enabled: user.role !== 'orang_tua' || Boolean(studentId),
  });

  // Ringkasan tunggakan selalu dihitung dari tagihan belum lunas
  const outstandingQuery = { status: 'outstanding', student_id: studentId, per_page: 1 };
  const { data: outstanding } = useQuery({
    queryKey: financeKeys.invoices(outstandingQuery),
    queryFn: () => fetchInvoices(outstandingQuery),
    enabled: user.role !== 'orang_tua' || Boolean(studentId),
  });

  if (user.role === 'orang_tua' && !children.length) {
    return <Alert type="info">Akun Anda belum terhubung dengan data siswa. Silakan hubungi admin sekolah.</Alert>;
  }

  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">Tagihan</h1>

      {children.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Pilih anak">
          {children.map((c) => (
            <button key={c.student_id} type="button" role="tab" aria-selected={c.student_id === studentId}
              onClick={() => setParam('anak', c.student_id)}
              className={cn('shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition',
                c.student_id === studentId ? 'bg-sky-400/30 text-white' : 'bg-white/10 text-white/60 hover:bg-white/15')}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      <GlassCard className="p-5">
        <p className="text-sm text-white/60">Total tagihan belum lunas</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">
          {outstanding ? formatRupiah(outstanding.summary.total_outstanding) : '…'}
        </p>
        {outstanding && (
          <p className="mt-1 text-sm text-white/50">
            {outstanding.summary.count_outstanding
              ? `${outstanding.summary.count_outstanding} tagihan · bayar dengan QRIS dari e-wallet atau m-banking apa pun`
              : 'Tidak ada tunggakan 🎉'}
          </p>
        )}
      </GlassCard>

      <div className="glass flex rounded-2xl p-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
            onClick={() => setParam('tab', t.key)}
            className={cn('h-10 flex-1 rounded-xl text-sm font-semibold transition',
              tab === t.key ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white')}>
            {t.label}
          </button>
        ))}
      </div>

      {isPending && <div className="grid place-items-center py-10"><Spinner className="size-7" /></div>}
      {error && <Alert type="error">{error.message}</Alert>}

      {data && data.items.length === 0 && (
        <GlassCard className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          {tab === 'outstanding'
            ? <PartyPopper aria-hidden className="size-10 text-emerald-300" />
            : <Receipt aria-hidden className="size-10 text-white/40" />}
          <p className="font-semibold">{tab === 'outstanding' ? 'Semua tagihan sudah lunas' : 'Belum ada tagihan lunas'}</p>
        </GlassCard>
      )}

      <ul className="space-y-3">
        {data?.items.map((inv) => (
          <li key={inv.id}>
            <Link to={`/tagihan/${inv.id}`}
              className="glass flex items-center gap-4 rounded-3xl p-4 transition hover:bg-white/15 active:scale-[0.99]">
              <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500/60 to-sky-500/60">
                <Receipt aria-hidden className="size-6" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-tight">{inv.title}</p>
                <p className="text-lg font-bold">{formatRupiah(inv.status === 'paid' ? inv.amount_paid : inv.outstanding)}</p>
                <p className="text-xs text-white/50">
                  {inv.status === 'paid' ? 'Lunas' : `Jatuh tempo ${formatShortDate(inv.due_date)}`}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <InvoiceStatusBadge invoice={inv} />
                <ChevronRight aria-hidden className="size-5 text-white/40" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
