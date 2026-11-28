/**
 * Adapter MOCK — mensimulasikan payment gateway untuk development & testing
 * (tanpa akun Midtrans). Hanya aktif jika PAYMENT_PROVIDER=mock dan NODE_ENV
 * bukan production (divalidasi di config/env.js).
 *
 * "Membayar" dilakukan lewat endpoint POST /api/v1/payments/mock/:orderId/pay.
 * State disimpan di memori: hilang saat server restart (cukup untuk simulasi).
 */
import crypto from 'node:crypto';

const paidOrders = new Map(); // orderId -> amount
const expiries = new Map();   // orderId -> Date

export async function createQris({ orderId, amount, expiryMinutes }) {
  const expiresAt = new Date(Date.now() + expiryMinutes * 60_000);
  expiries.set(orderId, expiresAt);
  return {
    trxId: `mock-${crypto.randomUUID()}`,
    // Bukan QRIS sungguhan; hanya untuk ditampilkan & di-scan saat simulasi
    qrString: `MOCKQRIS|${orderId}|${amount}`,
    qrImageUrl: null,
    expiresAt,
    raw: { provider: 'mock', order_id: orderId, gross_amount: amount },
  };
}

export async function getStatus(orderId) {
  if (paidOrders.has(orderId)) {
    return { status: 'success', amount: paidOrders.get(orderId), trxId: null, raw: { provider: 'mock', paid: true } };
  }
  const exp = expiries.get(orderId);
  if (!exp) return null;
  return { status: exp < new Date() ? 'expired' : 'pending', amount: null, trxId: null, raw: { provider: 'mock' } };
}

/** Webhook mock tidak dipakai (pembayaran disimulasikan lewat markPaid). */
export function parseNotification() {
  return { signatureValid: false, orderId: null, transactionStatus: null };
}

/** Simulasi: pelanggan berhasil membayar */
export function markPaid(orderId, amount) {
  paidOrders.set(orderId, amount);
}
