/** 80.17 -> '80,17', 85 -> '85', null -> '–' */
export const formatScore = (n) => (n === null || n === undefined
  ? '–'
  : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(Number(n)));

/**
 * Teks input guru -> angka. Menerima koma atau titik desimal ("72,5" / "72.5").
 * @returns {number|null|undefined} null = kosong, undefined = tidak valid
 */
export function parseScore(text) {
  const t = String(text ?? '').trim().replace(',', '.');
  if (t === '') return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 0 && n <= 100 ? n : undefined;
}

/** Angka -> teks untuk input (pakai koma desimal) */
export const scoreToInput = (n) => (n === null || n === undefined ? '' : String(Number(n)).replace('.', ','));
