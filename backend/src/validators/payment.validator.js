import { z } from 'zod';

const id = (label) => z.coerce.number({ error: `${label} harus berupa angka` }).int().positive(`${label} tidak valid`);

// GET /invoices
export const listInvoicesQuery = z.object({
  student_id: id('student_id').optional(),
  class_id: id('class_id').optional(),
  status: z.enum(['outstanding', 'unpaid', 'partial', 'paid', 'cancelled', 'expired', 'pending'], {
    error: 'Status tagihan tidak valid',
  }).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(20),
});

export const invoiceIdParams = z.object({ id: id('id') });
export const paymentIdParams = z.object({ id: id('id') });

// POST /invoices/generate-spp (admin)
export const generateSppBody = z.object({
  period_year: z.coerce.number().int().min(2000).max(2100),
  period_month: z.coerce.number().int().min(1, 'Bulan 1-12').max(12, 'Bulan 1-12'),
  amount: z.coerce.number({ error: 'Nominal wajib diisi' }).int('Nominal harus bilangan bulat rupiah')
    .min(1000, 'Nominal minimal Rp1.000').max(100_000_000),
  due_date: z.iso.date({ error: 'Format tanggal jatuh tempo harus YYYY-MM-DD' }),
  class_id: id('class_id').optional(),
});

// POST /payments/mock/:orderId/pay (development)
export const orderIdParams = z.object({ orderId: z.string().trim().min(1).max(100) });
