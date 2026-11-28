import { cn } from '../../../lib/cn';

/**
 * Badge status tagihan. Tagihan belum lunas yang lewat jatuh tempo ditandai "Terlambat".
 */
export function InvoiceStatusBadge({ invoice, className }) {
  let label;
  let style;
  if (invoice.status === 'paid') {
    [label, style] = ['Lunas', 'bg-emerald-400/20 text-emerald-200'];
  } else if (invoice.status === 'cancelled') {
    [label, style] = ['Dibatalkan', 'bg-white/10 text-white/60'];
  } else if (invoice.active_payment_id) {
    [label, style] = ['Menunggu bayar', 'bg-sky-400/20 text-sky-200'];
  } else if (invoice.is_overdue) {
    [label, style] = ['Lewat jatuh tempo', 'bg-rose-400/20 text-rose-200'];
  } else if (invoice.status === 'partial') {
    [label, style] = ['Dibayar sebagian', 'bg-amber-400/20 text-amber-200'];
  } else {
    [label, style] = ['Belum dibayar', 'bg-amber-400/20 text-amber-200'];
  }
  return (
    <span className={cn('inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', style, className)}>
      {label}
    </span>
  );
}
