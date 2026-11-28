/**
 * Helper tanggal untuk kolom DATE ('YYYY-MM-DD').
 * Semua perhitungan dilakukan di UTC agar tidak tergeser timezone server.
 */
const SCHOOL_TZ = 'Asia/Jakarta';

/** Hari ISO-8601 (1 = Senin ... 7 = Minggu) dari string 'YYYY-MM-DD'. */
export function isoDayOfWeek(dateStr) {
  const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0 = Minggu
  return day === 0 ? 7 : day;
}

/** Tanggal "hari ini" menurut zona waktu sekolah (WIB), format 'YYYY-MM-DD'. */
export function todayInSchoolTz() {
  // Locale en-CA menghasilkan format YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_TZ }).format(new Date());
}

/** 'YYYY-MM-DD' -> 'Senin, 30 November 2026' */
export function formatDateID(dateStr) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${dateStr}T00:00:00Z`));
}

/** '07:00:00' -> '07:00' */
export const formatTime = (t) => String(t).slice(0, 5);
