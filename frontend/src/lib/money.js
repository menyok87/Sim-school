/** 350000 -> 'Rp350.000' */
export const formatRupiah = (n) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
}).format(Number(n ?? 0));

/** '2026-12-10' -> '10 Des 2026' */
export const formatShortDate = (dateStr) => new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`));

/** ISO timestamp -> '28 Nov 2026, 14.05' (WIB) */
export const formatDateTime = (iso) => new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
}).format(new Date(iso));
