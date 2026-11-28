/**
 * Adapter Midtrans Core API — QRIS.
 *
 *  - Charge  : POST {base}/v2/charge   { payment_type: 'qris', ... }
 *  - Status  : GET  {base}/v2/{order_id}/status
 *  - Webhook : signature_key = SHA512(order_id + status_code + gross_amount + ServerKey)
 *
 * Semua adapter mengembalikan bentuk data yang SAMA (lihat gateway.js), sehingga
 * service pembayaran tidak tahu gateway mana yang dipakai.
 */
import crypto from 'node:crypto';
import env from '../../../config/env.js';
import logger from '../../../utils/logger.js';
import ApiError from '../../../utils/ApiError.js';

const BASE_URL = env.MIDTRANS_API_URL
  || (env.MIDTRANS_IS_PRODUCTION ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com');
const AUTH = `Basic ${Buffer.from(`${env.MIDTRANS_SERVER_KEY}:`).toString('base64')}`;
const TIMEOUT_MS = 15_000;

/** Status Midtrans -> status internal (enum payment_status) */
export function mapStatus(transactionStatus) {
  switch (transactionStatus) {
    case 'settlement':
    case 'capture': return 'success';
    case 'pending': return 'pending';
    case 'expire': return 'expired';
    case 'cancel':
    case 'deny':
    case 'failure': return 'failed';
    case 'refund':
    case 'partial_refund': return 'refunded';
    default: return null; // status tidak dikenal -> abaikan
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: { Authorization: AUTH, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    logger.error('Midtrans tidak dapat dihubungi', { path, error: err.message });
    throw new ApiError(502, 'Layanan pembayaran sedang tidak dapat dihubungi. Coba beberapa saat lagi.', undefined, 'GATEWAY_UNAVAILABLE');
  }
  const data = await res.json().catch(() => ({}));
  return { httpStatus: res.status, data };
}

/** '2026-11-29 01:15:00' (WIB, format Midtrans) -> Date */
const parseWib = (s) => (s ? new Date(`${s.replace(' ', 'T')}+07:00`) : null);

/**
 * Buat transaksi QRIS.
 * @returns {Promise<{trxId:string, qrString:string|null, qrImageUrl:string|null, expiresAt:Date, raw:object}>}
 */
export async function createQris({ orderId, amount, expiryMinutes, itemName, customer }) {
  const { httpStatus, data } = await request('POST', '/v2/charge', {
    payment_type: 'qris',
    transaction_details: { order_id: orderId, gross_amount: amount },
    item_details: [{ id: orderId, price: amount, quantity: 1, name: itemName.slice(0, 50) }],
    customer_details: { first_name: customer.name.slice(0, 50), phone: customer.phone ?? undefined },
    custom_expiry: { expiry_duration: expiryMinutes, unit: 'minute' },
    qris: { acquirer: 'gopay' },
  });

  // Midtrans mengembalikan status_code di body (string), bukan hanya HTTP status
  if (httpStatus >= 300 || !['200', '201'].includes(String(data.status_code))) {
    logger.error('Midtrans menolak charge QRIS', { orderId, httpStatus, statusCode: data.status_code, message: data.status_message });
    throw new ApiError(502, 'Gagal membuat QR pembayaran. Coba beberapa saat lagi.', undefined, 'GATEWAY_ERROR');
  }

  const qrAction = (data.actions ?? []).find((a) => a.name === 'generate-qr-code');
  return {
    trxId: data.transaction_id,
    qrString: data.qr_string ?? null,
    qrImageUrl: qrAction?.url ?? null, // cadangan jika qr_string tidak tersedia
    expiresAt: parseWib(data.expiry_time) ?? new Date(Date.now() + expiryMinutes * 60_000),
    raw: data,
  };
}

/**
 * Cek status langsung ke Midtrans (sumber kebenaran).
 * @returns {Promise<{status:string|null, amount:number|null, trxId:string|null, raw:object}|null>} null jika transaksi tidak ditemukan
 */
export async function getStatus(orderId) {
  const { data } = await request('GET', `/v2/${encodeURIComponent(orderId)}/status`);
  if (String(data.status_code) === '404') return null;
  return {
    status: mapStatus(data.transaction_status),
    amount: data.gross_amount != null ? Number(data.gross_amount) : null,
    trxId: data.transaction_id ?? null,
    raw: data,
  };
}

/**
 * Verifikasi & normalisasi body webhook.
 * @returns {{signatureValid:boolean, orderId:string|null, transactionStatus:string|null}}
 */
export function parseNotification(body) {
  const { order_id: orderId, status_code: statusCode, gross_amount: grossAmount, signature_key: signature } = body ?? {};
  if (!orderId || !statusCode || !grossAmount || !signature) {
    return { signatureValid: false, orderId: orderId ?? null, transactionStatus: body?.transaction_status ?? null };
  }
  const expected = crypto.createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${env.MIDTRANS_SERVER_KEY}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return {
    signatureValid: a.length === b.length && crypto.timingSafeEqual(a, b),
    orderId,
    transactionStatus: body.transaction_status ?? null,
  };
}
