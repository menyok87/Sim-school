/**
 * Detail tagihan + pembayaran QRIS (siswa, orang tua; admin hanya melihat).
 *
 * Alur:
 *  "Bayar dengan QRIS" -> server membuat QR (atau mengembalikan QR aktif)
 *  -> status di-polling tiap 4 detik -> Lunas / Kedaluwarsa (buat QR baru).
 * Membuka ulang halaman saat QR masih aktif akan melanjutkan QR yang sama.
 */
import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { ArrowLeft, CheckCircle2, QrCode as QrIcon, RotateCcw } from 'lucide-react';
import { useAuthStore } from '../../auth/store';
import { fetchInvoice, fetchPayment, financeKeys, payWithQris, simulateMockPayment } from '../api';
import { InvoiceStatusBadge } from '../components/InvoiceStatusBadge';
import { QrisPanel } from '../components/QrisPanel';
import { formatDateTime, formatRupiah, formatShortDate } from '../../../lib/money';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Alert';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Spinner } from '../../../components/ui/Spinner';

const PAYMENT_STATUS = {
  success: ['Berhasil', 'text-emerald-200'],
  pending: ['Menunggu', 'text-sky-200'],
  expired: ['Kedaluwarsa', 'text-white/50'],
  failed: ['Gagal', 'text-rose-200'],
  refunded: ['Dikembalikan', 'text-amber-200'],
};

function Row({ label, value, strong }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-white/60">{label}</dt>
      <dd className={strong ? 'text-lg font-bold' : 'font-medium'}>{value}</dd>
    </div>
  );
}

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const role = useAuthStore((s) => s.user.role);
  const canPay = role === 'siswa' || role === 'orang_tua';
  const [paymentId, setPaymentId] = useState(null);
  const [justPaid, setJustPaid] = useState(false);

  const invoiceQ = useQuery({ queryKey: financeKeys.invoice(id), queryFn: () => fetchInvoice(id) });
  const invoice = invoiceQ.data;

  // Lanjutkan QR yang masih aktif (mis. halaman ditutup lalu dibuka lagi)
  useEffect(() => {
    if (invoice?.active_payment_id && !paymentId && canPay) setPaymentId(invoice.active_payment_id);
  }, [invoice, paymentId, canPay]);

  const paymentQ = useQuery({
    queryKey: financeKeys.payment(paymentId),
    queryFn: () => fetchPayment(paymentId),
    enabled: Boolean(paymentId),
    refetchInterval: (q) => (q.state.data?.payment.status === 'pending' ? 4000 : false),
    refetchIntervalInBackground: true,
  });
  const payment = paymentQ.data?.payment;

  const refreshAll = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: financeKeys.invoice(id) });
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
  }, [queryClient, id]);

  // Begitu pembayaran sukses: tampilkan konfirmasi & segarkan data tagihan
  useEffect(() => {
    if (payment?.status === 'success' && !justPaid) {
      setJustPaid(true);
      if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
      refreshAll();
    }
  }, [payment?.status, justPaid, refreshAll]);

  const pay = useMutation({
    mutationFn: () => payWithQris(id),
    onSuccess: (data) => {
      queryClient.setQueryData(financeKeys.payment(data.payment.id), { payment: data.payment, invoice });
      setPaymentId(data.payment.id);
      refreshAll();
    },
  });

  const simulate = useMutation({
    mutationFn: () => simulateMockPayment(payment.order_id),
    onSuccess: () => paymentQ.refetch(),
  });

  const onExpired = useCallback(() => { paymentQ.refetch(); }, [paymentQ]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-20 flex items-center gap-2 border-b border-white/10 bg-brand-900/70 px-2 pb-2 backdrop-blur-xl">
        <button type="button" onClick={() => navigate(-1)} aria-label="Kembali"
          className="grid size-11 place-items-center rounded-full hover:bg-white/10">
          <ArrowLeft className="size-5" />
        </button>
        <p className="truncate font-bold">{invoice?.title ?? 'Tagihan'}</p>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 py-4 pb-10">
        {invoiceQ.isPending && <div className="grid place-items-center py-16"><Spinner className="size-8" /></div>}
        {invoiceQ.error && <Alert type="error">{invoiceQ.error.message}</Alert>}

        {invoice && (
          <>
            <GlassCard className="p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-xl font-bold">{invoice.title}</h1>
                  <p className="truncate text-sm text-white/60">{invoice.student_name} · {invoice.class_name ?? '-'}</p>
                </div>
                <InvoiceStatusBadge invoice={invoice} />
              </div>
              <dl className="divide-y divide-white/10 text-sm">
                <Row label="No. tagihan" value={invoice.invoice_number} />
                <Row label="Jatuh tempo" value={formatShortDate(invoice.due_date)} />
                <Row label="Nominal" value={formatRupiah(invoice.amount)} />
                {invoice.discount > 0 && <Row label="Potongan" value={`− ${formatRupiah(invoice.discount)}`} />}
                {invoice.amount_paid > 0 && <Row label="Sudah dibayar" value={formatRupiah(invoice.amount_paid)} />}
                <Row label={invoice.status === 'paid' ? 'Status' : 'Sisa tagihan'}
                  value={invoice.status === 'paid' ? 'Lunas' : formatRupiah(invoice.outstanding)} strong />
              </dl>
            </GlassCard>

            {/* ---------------- Area pembayaran ---------------- */}
            {justPaid || invoice.status === 'paid' ? (
              <GlassCard className="p-6 text-center">
                <CheckCircle2 aria-hidden className="mx-auto size-14 text-emerald-300" />
                <p className="mt-2 text-xl font-bold">{justPaid ? 'Pembayaran berhasil!' : 'Tagihan lunas'}</p>
                <p className="mt-1 text-sm text-white/60">
                  {invoice.paid_at ? `Lunas pada ${formatDateTime(invoice.paid_at)} WIB.` : 'Terima kasih.'}
                  {justPaid && ' Bukti pembayaran dikirim ke WhatsApp orang tua.'}
                </p>
              </GlassCard>
            ) : canPay && payment?.status === 'pending' ? (
              <QrisPanel
                payment={payment}
                onExpired={onExpired}
                onSimulatePay={() => simulate.mutate()}
                simulating={simulate.isPending}
              />
            ) : canPay ? (
              <div className="space-y-3">
                {payment?.status === 'expired' && (
                  <Alert type="info">QR sebelumnya sudah kedaluwarsa. Silakan buat QR baru.</Alert>
                )}
                {payment?.status === 'failed' && <Alert type="error">Pembayaran gagal. Silakan coba lagi.</Alert>}
                {pay.error && <Alert type="error">{pay.error.message}</Alert>}
                <Button className="h-14 w-full text-base" loading={pay.isPending} onClick={() => pay.mutate()}>
                  {payment ? <RotateCcw aria-hidden className="size-5" /> : <QrIcon aria-hidden className="size-5" />}
                  {payment ? 'Buat QR baru' : `Bayar ${formatRupiah(invoice.outstanding)} dengan QRIS`}
                </Button>
                <p className="text-center text-xs text-white/50">
                  Bisa dibayar dari GoPay, OVO, DANA, ShopeePay, LinkAja & m-banking semua bank.
                </p>
              </div>
            ) : null}

            {invoice.payments?.length > 0 && (
              <GlassCard as="section" className="p-5">
                <h2 className="mb-2 font-semibold">Riwayat pembayaran</h2>
                <ul className="divide-y divide-white/10 text-sm">
                  {invoice.payments.map((p) => {
                    const [label, color] = PAYMENT_STATUS[p.status] ?? [p.status, ''];
                    return (
                      <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div>
                          <p className="font-medium">QRIS · {formatRupiah(p.amount)}</p>
                          <p className="text-xs text-white/50">{formatDateTime(p.paid_at ?? p.created_at)} WIB</p>
                        </div>
                        <span className={`text-xs font-semibold ${color}`}>{label}</span>
                      </li>
                    );
                  })}
                </ul>
              </GlassCard>
            )}
          </>
        )}
      </main>
    </div>
  );
}
