/**
 * Helper tanggal. Semua tanggal "kalender" memakai zona sekolah (WIB) agar
 * guru yang membuka aplikasi pukul 06.30 tidak terbaca masih "kemarin" (UTC).
 */
const TZ = 'Asia/Jakarta';

/** 'YYYY-MM-DD' hari ini menurut WIB */
export const todayWIB = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

/** 'YYYY-MM' bulan ini menurut WIB */
export const thisMonthWIB = () => todayWIB().slice(0, 7);

const parse = (dateStr) => new Date(`${dateStr}T00:00:00Z`);

/** '2026-11-28' -> 'Sabtu, 28 November 2026' (atau format pendek) */
export function formatDate(dateStr, { short = false } = {}) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: short ? 'short' : 'long',
    day: 'numeric',
    month: short ? 'short' : 'long',
    year: short ? undefined : 'numeric',
    timeZone: 'UTC',
  }).format(parse(dateStr));
}

/** '2026-11' -> 'November 2026' */
export const formatMonth = (ym) => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  .format(parse(`${ym}-01`));

/** '07:00:00' -> '07:00' */
export const formatTime = (t) => String(t ?? '').slice(0, 5);

/** Rentang tanggal satu bulan: '2026-11' -> { from: '2026-11-01', to: '2026-11-30' } (dipotong di hari ini) */
export function monthRange(ym) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const to = `${ym}-${String(last).padStart(2, '0')}`;
  const today = todayWIB();
  return { from: `${ym}-01`, to: to > today ? today : to };
}

/** Geser tanggal N hari: addDays('2026-11-28', -1) -> '2026-11-27' */
export function addDays(dateStr, n) {
  const d = parse(dateStr);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
