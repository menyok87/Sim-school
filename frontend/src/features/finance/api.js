import { api } from '../../lib/api';

const unwrap = (res) => res.data.data;

export const financeKeys = {
  invoices: (params) => ['invoices', params],
  invoice: (id) => ['invoice', Number(id)],
  payment: (id) => ['payment', Number(id)],
};

/** Daftar tagihan; mengembalikan { items, summary, meta } */
export async function fetchInvoices(params) {
  const res = await api.get('/invoices', { params });
  return { ...res.data.data, meta: res.data.meta };
}

export const fetchInvoice = async (id) => unwrap(await api.get(`/invoices/${id}`));

/** Buat / ambil ulang QR pembayaran untuk sisa tagihan */
export const payWithQris = async (invoiceId) => unwrap(await api.post(`/invoices/${invoiceId}/pay-qris`));

/** Status pembayaran (di-polling) -> { payment, invoice } */
export const fetchPayment = async (id) => unwrap(await api.get(`/payments/${id}`));

/** Admin: buat tagihan SPP satu periode */
export const generateSpp = async (body) => (await api.post('/invoices/generate-spp', body)).data;

/** Development (PAYMENT_PROVIDER=mock): simulasikan pembayaran berhasil */
export const simulateMockPayment = async (orderId) => unwrap(await api.post(`/payments/mock/${encodeURIComponent(orderId)}/pay`));
