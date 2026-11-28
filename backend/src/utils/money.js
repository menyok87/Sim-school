/** 350000 -> 'Rp350.000' */
export const formatRupiah = (n) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
}).format(Number(n));

/** Nominal rupiah sebagai bilangan bulat (QRIS tidak mengenal sen) */
export const toIdrInteger = (n) => Math.round(Number(n));

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
  'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const monthName = (m) => MONTHS[m - 1];
