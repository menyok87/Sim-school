/**
 * Routes: Keuangan
 *   /api/v1/invoices  — tagihan (siswa, orang tua, admin)
 *   /api/v1/payments  — status pembayaran, webhook gateway, simulasi (dev)
 */
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import env from '../config/env.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/role.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as PaymentController from '../controllers/payment.controller.js';
import {
  listInvoicesQuery, invoiceIdParams, paymentIdParams, generateSppBody, orderIdParams,
} from '../validators/payment.validator.js';

// ---------------------------------------------------------------- /invoices
export const invoiceRouter = Router();
invoiceRouter.use(authenticate);

invoiceRouter.get(
  '/',
  authorize('admin', 'siswa', 'orang_tua'),
  validate({ query: listInvoicesQuery }),
  PaymentController.listInvoices,
);

invoiceRouter.post(
  '/generate-spp',
  authorize('admin'),
  validate({ body: generateSppBody }),
  PaymentController.generateSpp,
);

invoiceRouter.get(
  '/:id',
  authorize('admin', 'siswa', 'orang_tua'),
  validate({ params: invoiceIdParams }),
  PaymentController.getInvoice,
);

// Membuat QR = memulai transaksi di gateway -> batasi agar tidak disalahgunakan
const payLimiter = rateLimit({
  windowMs: 10 * 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `pay:${req.user.id}`,
  message: { success: false, code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan pembayaran. Coba lagi beberapa menit lagi.' },
});

invoiceRouter.post(
  '/:id/pay-qris',
  authorize('siswa', 'orang_tua'),
  payLimiter,
  validate({ params: invoiceIdParams }),
  PaymentController.payWithQris,
);

// ---------------------------------------------------------------- /payments
export const paymentRouter = Router();

// Webhook: TANPA login — keaslian diverifikasi lewat signature + cek ulang status ke gateway
paymentRouter.post('/webhook/:gateway', PaymentController.webhook);

// Simulasi bayar hanya terdaftar saat memakai provider mock di luar production
if (env.PAYMENT_PROVIDER === 'mock' && !env.isProduction) {
  paymentRouter.post('/mock/:orderId/pay', validate({ params: orderIdParams }), PaymentController.simulateMockPayment);
}

paymentRouter.get(
  '/:id',
  authenticate,
  authorize('admin', 'siswa', 'orang_tua'),
  validate({ params: paymentIdParams }),
  PaymentController.getPayment,
);
