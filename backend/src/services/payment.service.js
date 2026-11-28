/**
 * Payment Service — tagihan SPP & pembayaran QRIS.
 *
 * Alur pembayaran:
 *  1. Siswa/orang tua menekan "Bayar QRIS"  -> createQrisPayment()
 *     - Tagihan dikunci (SELECT ... FOR UPDATE) agar dua klik bersamaan tidak
 *       membuat dua QR. Jika masih ada QR aktif untuk tagihan itu, QR yang sama
 *       dikembalikan (idempoten). Database juga menjamin maksimal 1 pending/tagihan.
 *  2. Pelanggan membayar di e-wallet / m-banking apa pun (QRIS).
 *  3. Gateway mengirim webhook -> handleWebhook()
 *     - Signature diverifikasi, payload dicatat di payment_notifications.
 *     - Status TIDAK diambil dari isi webhook, tetapi dicek ulang ke API gateway
 *       (sumber kebenaran) -> webhook palsu tidak bisa menandai lunas.
 *  4. applyStatus() memperbarui pembayaran & tagihan dalam satu transaksi:
 *     - idempoten (webhook berulang tidak menambah amount_paid dua kali),
 *     - nominal harus sama dengan nominal QR,
 *     - status 'success' tidak pernah diturunkan lagi.
 *  5. WhatsApp bukti pembayaran ke orang tua (background).
 *
 * Aplikasi juga mem-polling GET /payments/:id; jika webhook terlambat/tidak sampai
 * (mis. server development tanpa URL publik), status disinkronkan langsung ke gateway.
 */
import env from '../config/env.js';
import logger from '../utils/logger.js';
import ApiError from '../utils/ApiError.js';
import { withTransaction } from '../config/database.js';
import { formatRupiah, monthName, toIdrInteger } from '../utils/money.js';
import { gateway, gatewayName, providers } from './payment/gateway.js';
import * as MockProvider from './payment/providers/mock.provider.js';
import * as InvoiceModel from '../models/invoice.model.js';
import * as PaymentModel from '../models/payment.model.js';
import * as PaymentNotificationModel from '../models/paymentNotification.model.js';
import * as StudentModel from '../models/student.model.js';
import * as NotificationLog from '../models/notificationLog.model.js';
import * as WhatsApp from './whatsapp.service.js';

const SYNC_INTERVAL_MS = 10_000;   // jeda minimal antar-sinkronisasi status saat polling
const lastSyncAt = new Map();      // paymentId -> timestamp (per proses)

// ----------------------------------------------------------------------------
// Helper akses & presentasi
// ----------------------------------------------------------------------------

/**
 * ID siswa yang tagihannya boleh diakses user.
 * @returns {Promise<number[]|null>} null = semua (admin)
 */
async function allowedStudentIds(user) {
  switch (user.role) {
    case 'admin': return null;
    case 'siswa': {
      const student = await StudentModel.findByUserId(user.id);
      return student ? [student.id] : [];
    }
    case 'orang_tua': return StudentModel.findChildIdsOfParentUser(user.id);
    default: throw ApiError.forbidden('Anda tidak memiliki akses ke data keuangan');
  }
}

async function assertInvoiceAccess(user, invoice) {
  const ids = await allowedStudentIds(user);
  // 404 (bukan 403) agar tidak membocorkan keberadaan tagihan milik siswa lain
  if (ids && !ids.includes(invoice.student_id)) throw ApiError.notFound('Tagihan tidak ditemukan');
}

export const invoiceTitle = (inv) => (inv.category === 'SPP' && inv.period_month
  ? `SPP ${monthName(inv.period_month)} ${inv.period_year}`
  : inv.description || inv.category);

const presentInvoice = (inv) => ({ ...inv, title: invoiceTitle(inv) });

function presentPayment(p) {
  return {
    id: p.id,
    invoice_id: p.invoice_id,
    gateway: p.gateway,
    order_id: p.gateway_order_id,
    method: p.method,
    merchant_name: env.SCHOOL_NAME,
    amount: p.amount,
    status: p.status,
    qr_string: p.status === 'pending' ? p.qr_string : null,      // QR hanya relevan saat menunggu bayar
    qr_image_url: p.status === 'pending' ? p.payment_url : null,
    expires_at: p.expired_at,
    paid_at: p.paid_at,
    created_at: p.created_at,
  };
}

// ----------------------------------------------------------------------------
// Tagihan
// ----------------------------------------------------------------------------

export async function listInvoices(user, q) {
  let studentIds = await allowedStudentIds(user);
  if (q.student_id) {
    if (studentIds && !studentIds.includes(q.student_id)) throw ApiError.forbidden();
    studentIds = [q.student_id];
  }

  const empty = { items: [], summary: { total: 0, total_outstanding: 0, count_outstanding: 0, total_paid: 0 } };
  const isAdmin = user.role === 'admin';
  const result = studentIds && !studentIds.length ? empty : await InvoiceModel.list({
    studentIds,
    status: q.status,
    year: q.year,
    month: q.month,
    classId: isAdmin ? q.class_id : undefined,
    search: isAdmin ? q.search : undefined,
    limit: q.per_page,
    offset: (q.page - 1) * q.per_page,
  });

  return {
    items: result.items.map(presentInvoice),
    summary: result.summary,
    meta: { page: q.page, per_page: q.per_page, total: result.summary.total },
  };
}

export async function getInvoice(user, id) {
  const invoice = await InvoiceModel.findDetail(id);
  if (!invoice) throw ApiError.notFound('Tagihan tidak ditemukan');
  await assertInvoiceAccess(user, invoice);
  const payments = await PaymentModel.listByInvoice(id);
  return { ...presentInvoice(invoice), payments };
}

/** Admin: buat tagihan SPP satu periode untuk semua siswa aktif / satu kelas */
export async function generateSpp(user, body) {
  const result = await InvoiceModel.generateSpp({
    year: body.period_year,
    month: body.period_month,
    amount: body.amount,
    dueDate: body.due_date,
    classId: body.class_id,
    createdBy: user.id,
    description: `SPP ${monthName(body.period_month)} ${body.period_year}`,
  });
  logger.info('Generate tagihan SPP', { userId: user.id, ...body, ...result });
  return { ...result, skipped: result.targeted - result.created };
}

// ----------------------------------------------------------------------------
// Pembayaran QRIS
// ----------------------------------------------------------------------------

/**
 * Buat (atau kembalikan) QR pembayaran untuk sisa tagihan.
 */
export async function createQrisPayment(user, invoiceId) {
  // QR lama yang sudah lewat waktu: cek dulu ke gateway (mungkin dibayar di detik terakhir)
  await syncExpiredPendingOfInvoice(invoiceId);

  const result = await withTransaction(async (tx) => {
    const invoice = await InvoiceModel.findForUpdate(invoiceId, tx);
    if (!invoice) throw ApiError.notFound('Tagihan tidak ditemukan');
    await assertInvoiceAccess(user, invoice);

    if (invoice.status === 'cancelled') throw ApiError.unprocessable('Tagihan ini sudah dibatalkan');
    const amount = toIdrInteger(invoice.outstanding);
    if (invoice.status === 'paid' || amount <= 0) {
      throw new ApiError(422, 'Tagihan ini sudah lunas', undefined, 'ALREADY_PAID');
    }

    const pending = await PaymentModel.findPendingByInvoiceForUpdate(invoice.id, tx);
    if (pending) {
      if (pending.expired_at > new Date() && toIdrInteger(pending.amount) === amount) {
        return { payment: pending, reused: true }; // QR yang sama masih berlaku
      }
      await PaymentModel.updateStatus(pending.id, { status: 'expired' }, tx);
    }

    const student = await StudentModel.findById(invoice.student_id, tx);
    // order_id unik & mudah dilacak: SPP-<id tagihan>-<waktu base36>
    const orderId = `SPP-${invoice.id}-${Date.now().toString(36).toUpperCase()}`;
    const qr = await gateway.createQris({
      orderId,
      amount,
      expiryMinutes: env.QRIS_EXPIRY_MINUTES,
      itemName: invoiceTitle(invoice),
      customer: { name: student?.name ?? 'Siswa' },
    });

    const payment = await PaymentModel.create({
      invoiceId: invoice.id,
      gateway: gatewayName,
      orderId,
      trxId: qr.trxId,
      amount,
      qrString: qr.qrString,
      qrImageUrl: qr.qrImageUrl,
      raw: qr.raw,
      expiresAt: qr.expiresAt,
      createdBy: user.id,
    }, tx);
    logger.info('QR pembayaran dibuat', { invoiceId: invoice.id, paymentId: payment.id, orderId, amount, userId: user.id });
    return { payment, reused: false };
  });

  return { reused: result.reused, payment: presentPayment(result.payment) };
}

/**
 * Status pembayaran (di-polling aplikasi setiap beberapa detik).
 * Jika masih pending, status disinkronkan ke gateway (dibatasi tiap 10 detik).
 */
export async function getPayment(user, paymentId) {
  let payment = await PaymentModel.findById(paymentId);
  if (!payment) throw ApiError.notFound('Pembayaran tidak ditemukan');
  const invoiceForAccess = await InvoiceModel.findDetail(payment.invoice_id);
  await assertInvoiceAccess(user, invoiceForAccess);

  if (payment.status === 'pending') {
    const expired = payment.expired_at <= new Date();
    const last = lastSyncAt.get(payment.id) ?? 0;
    if (expired || Date.now() - last > SYNC_INTERVAL_MS) {
      lastSyncAt.set(payment.id, Date.now());
      await syncPayment(payment).catch((err) => logger.warn('Sinkronisasi status pembayaran gagal', { paymentId, error: err.message }));
      payment = await PaymentModel.findById(paymentId);
      // Gateway tidak menjawab tetapi QR sudah lewat waktu -> anggap kedaluwarsa
      if (payment.status === 'pending' && expired) {
        payment = (await PaymentModel.expireIfPending(payment.id)) ?? await PaymentModel.findById(paymentId);
      }
    }
  }
  if (payment.status !== 'pending') lastSyncAt.delete(payment.id);

  const invoice = await InvoiceModel.findDetail(payment.invoice_id);
  return { payment: presentPayment(payment), invoice: presentInvoice(invoice) };
}

/** Ambil status resmi dari gateway lalu terapkan */
async function syncPayment(payment) {
  const provider = providers[payment.gateway];
  if (!provider) return null;
  const status = await provider.getStatus(payment.gateway_order_id);
  if (!status?.status) return null;
  return applyStatus(payment.gateway_order_id, status);
}

async function syncExpiredPendingOfInvoice(invoiceId) {
  const stale = await PaymentModel.findExpiredPendingByInvoice(invoiceId);
  for (const p of stale) {
    await syncPayment(p).catch((err) => logger.warn('Sinkronisasi QR kedaluwarsa gagal', { paymentId: p.id, error: err.message }));
  }
}

/**
 * Terapkan status dari gateway ke pembayaran & tagihan (idempoten).
 * @param {string} orderId
 * @param {{status:string, amount?:number|null, raw?:object, trxId?:string|null}} update
 * @returns {Promise<{result:string}>}
 */
export async function applyStatus(orderId, update) {
  const outcome = await withTransaction(async (tx) => {
    const payment = await PaymentModel.findByOrderIdForUpdate(orderId, tx);
    if (!payment) return { result: 'unknown_order' };
    if (payment.status === update.status) return { result: 'unchanged' };

    // Pembayaran sukses bersifat final; hanya refund yang boleh mengubahnya
    if (payment.status === 'success') {
      if (update.status === 'refunded') {
        await PaymentModel.updateStatus(payment.id, { status: 'refunded', raw: update.raw }, tx);
        logger.warn('Pembayaran di-refund oleh gateway; sesuaikan tagihan secara manual', { orderId });
        return { result: 'refunded' };
      }
      return { result: 'ignored' };
    }

    if (update.status === 'success') {
      // Nominal harus sama persis dengan nominal QR yang kita buat
      if (update.amount != null && toIdrInteger(update.amount) !== toIdrInteger(payment.amount)) {
        logger.error('Nominal pembayaran tidak sesuai, tagihan TIDAK ditandai lunas', {
          orderId, expected: payment.amount, received: update.amount,
        });
        return { result: 'amount_mismatch' };
      }
      const invoiceBefore = await InvoiceModel.findForUpdate(payment.invoice_id, tx);
      const paid = await PaymentModel.updateStatus(payment.id, { status: 'success', raw: update.raw, trxId: update.trxId }, tx);
      const invoice = await InvoiceModel.applyPayment(payment.invoice_id, payment.amount, tx);
      if (invoiceBefore.status === 'paid') {
        // Mis. QR lama dibayar setelah tagihan dilunasi lewat QR lain
        logger.warn('Pembayaran ganda: tagihan sudah lunas sebelumnya, perlu refund manual', {
          orderId, invoiceId: payment.invoice_id, amount: payment.amount,
        });
      }
      logger.info('Pembayaran berhasil', { orderId, invoiceId: invoice.id, invoiceStatus: invoice.status });
      return { result: 'paid', payment: paid, invoice };
    }

    if (update.status === 'pending') return { result: 'unchanged' };
    await PaymentModel.updateStatus(payment.id, { status: update.status, raw: update.raw, trxId: update.trxId }, tx);
    return { result: update.status };
  });

  if (outcome.result === 'paid') dispatchReceipt(outcome.payment);
  return outcome;
}

// ----------------------------------------------------------------------------
// Webhook & simulasi
// ----------------------------------------------------------------------------

/**
 * Webhook dari payment gateway (tanpa login; keaslian dicek lewat signature).
 * Melempar error 5xx jika pemrosesan gagal agar gateway mengirim ulang (retry).
 */
export async function handleWebhook(gatewayKey, body) {
  const provider = providers[gatewayKey];
  if (!provider || gatewayKey === 'mock') throw ApiError.notFound('Gateway tidak dikenal');

  const parsed = provider.parseNotification(body);
  const logId = await PaymentNotificationModel.create({
    gateway: gatewayKey,
    orderId: parsed.orderId,
    transactionStatus: parsed.transactionStatus,
    signatureValid: parsed.signatureValid,
    payload: body,
    result: parsed.signatureValid ? 'received' : 'rejected',
  });

  if (!parsed.signatureValid) {
    logger.warn('Webhook pembayaran dengan signature tidak valid ditolak', { gateway: gatewayKey, orderId: parsed.orderId });
    throw ApiError.forbidden('Signature tidak valid');
  }

  try {
    // Jangan percaya isi webhook mentah: ambil status resmi dari API gateway
    const status = await provider.getStatus(parsed.orderId);
    if (!status?.status) {
      await PaymentNotificationModel.setResult(logId, 'ignored', 'Transaksi/status tidak dikenali gateway');
      return { result: 'ignored' };
    }
    const outcome = await applyStatus(parsed.orderId, status);
    await PaymentNotificationModel.setResult(logId, outcome.result);
    return outcome;
  } catch (err) {
    await PaymentNotificationModel.setResult(logId, 'error', err.message).catch(() => {});
    throw err;
  }
}

/** Development: simulasikan pelanggan membayar QR (hanya PAYMENT_PROVIDER=mock) */
export async function simulateMockPayment(orderId) {
  if (gatewayName !== 'mock' || env.isProduction) throw ApiError.notFound();
  MockProvider.markPaid(orderId, null);
  const outcome = await applyStatus(orderId, { status: 'success', amount: null, raw: { provider: 'mock', simulated: true } });
  if (outcome.result === 'unknown_order') throw ApiError.notFound('Order tidak ditemukan');
  return outcome;
}

// ----------------------------------------------------------------------------
// Bukti pembayaran via WhatsApp
// ----------------------------------------------------------------------------

function dispatchReceipt(payment) {
  setImmediate(() => {
    sendReceipt(payment).catch((err) => logger.error('Gagal mengirim bukti pembayaran', { paymentId: payment.id, error: err.message }));
  });
}

async function sendReceipt(payment) {
  const invoice = await InvoiceModel.findDetail(payment.invoice_id);
  const contacts = await StudentModel.findParentContacts(invoice.student_id);
  const paidAt = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta',
  }).format(new Date(payment.paid_at));
  const statusLine = invoice.status === 'paid'
    ? '✅ Status   : *LUNAS*'
    : `⏳ Sisa     : ${formatRupiah(invoice.outstanding)}`;

  for (const c of contacts) {
    const message = [
      `*Pembayaran Diterima — ${env.SCHOOL_NAME}*`,
      '',
      `Yth. Bapak/Ibu ${c.name},`,
      `Pembayaran *${invoiceTitle(invoice)}* untuk ananda *${invoice.student_name}* (${invoice.class_name ?? '-'}) `
        + `sebesar *${formatRupiah(payment.amount)}* telah kami terima.`,
      '',
      `🧾 No. Tagihan : ${invoice.invoice_number}`,
      '💳 Metode    : QRIS',
      `🕒 Waktu     : ${paidAt} WIB`,
      statusLine,
      '',
      'Terima kasih.',
      `_Pesan otomatis dari ${env.APP_NAME}. Mohon tidak membalas pesan ini._`,
    ].join('\n');

    const result = await WhatsApp.sendMessage(c.phone, message);
    await NotificationLog.create({
      channel: 'whatsapp',
      recipientUserId: c.user_id,
      recipient: result.number ?? c.phone,
      eventType: 'payment.success',
      referenceTable: 'payments',
      referenceId: payment.id,
      message,
      status: result.ok ? 'sent' : 'failed',
      providerResponse: result.response,
      errorMessage: result.error,
    }).catch((err) => logger.error('Gagal menulis notification_logs', { error: err.message }));
  }
}
