/**
 * Payment Controller — tagihan, pembayaran QRIS, webhook gateway.
 */
import * as PaymentService from '../services/payment.service.js';
import { sendSuccess } from '../utils/response.js';
import logger from '../utils/logger.js';

/** GET /api/v1/invoices */
export async function listInvoices(req, res) {
  const { items, summary, meta } = await PaymentService.listInvoices(req.user, req.validated.query);
  return sendSuccess(res, { message: 'Daftar tagihan', data: { items, summary }, meta });
}

/** GET /api/v1/invoices/:id */
export async function getInvoice(req, res) {
  const data = await PaymentService.getInvoice(req.user, req.validated.params.id);
  return sendSuccess(res, { message: 'Detail tagihan', data });
}

/** POST /api/v1/invoices/:id/pay-qris */
export async function payWithQris(req, res) {
  const data = await PaymentService.createQrisPayment(req.user, req.validated.params.id);
  return sendSuccess(res, {
    status: data.reused ? 200 : 201,
    message: data.reused ? 'QR pembayaran masih berlaku' : 'QR pembayaran dibuat',
    data,
  });
}

/** POST /api/v1/invoices/generate-spp (admin) */
export async function generateSpp(req, res) {
  const data = await PaymentService.generateSpp(req.user, req.validated.body);
  return sendSuccess(res, {
    status: data.created ? 201 : 200,
    message: `${data.created} tagihan dibuat` + (data.skipped ? `, ${data.skipped} sudah ada sebelumnya` : ''),
    data,
  });
}

/** GET /api/v1/payments/:id — di-polling aplikasi selama menunggu pembayaran */
export async function getPayment(req, res) {
  res.set('Cache-Control', 'no-store');
  const data = await PaymentService.getPayment(req.user, req.validated.params.id);
  return sendSuccess(res, { message: 'Status pembayaran', data });
}

/**
 * POST /api/v1/payments/webhook/:gateway
 * Gateway menganggap respons 2xx = diterima; respons lain akan dikirim ulang.
 */
export async function webhook(req, res) {
  const outcome = await PaymentService.handleWebhook(req.params.gateway, req.body);
  logger.info('Webhook pembayaran diproses', { gateway: req.params.gateway, result: outcome.result });
  return res.status(200).json({ success: true, result: outcome.result });
}

/** POST /api/v1/payments/mock/:orderId/pay — hanya development (PAYMENT_PROVIDER=mock) */
export async function simulateMockPayment(req, res) {
  const outcome = await PaymentService.simulateMockPayment(req.validated.params.orderId);
  return sendSuccess(res, { message: 'Simulasi pembayaran berhasil', data: { result: outcome.result } });
}
