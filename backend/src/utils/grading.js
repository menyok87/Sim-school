/**
 * Aturan perhitungan nilai.
 *
 * Nilai akhir mapel = rata-rata berbobot seluruh penilaian yang SUDAH dinilai:
 *     Σ(nilai × bobot) / Σ(bobot)
 * Penilaian yang belum ada nilainya untuk siswa tsb tidak ikut dihitung
 * (ditampilkan terpisah sebagai "belum dinilai").
 *
 * Predikat mengikuti KKM/KKTP mapel; rentang di atas KKM dibagi tiga sama besar:
 *     D : nilai < KKM                 (belum tuntas)
 *     C : KKM      ≤ nilai < KKM + i
 *     B : KKM + i  ≤ nilai < KKM + 2i
 *     A : nilai ≥ KKM + 2i            dengan i = (100 − KKM) / 3
 */

/** Bobot bawaan per jenis penilaian (guru tetap bisa mengubah per penilaian) */
export const DEFAULT_WEIGHTS = Object.freeze({
  tugas: 1, kuis: 1, uh: 2, praktik: 2, proyek: 2, uts: 3, uas: 4,
});

export const TYPE_LABELS = Object.freeze({
  tugas: 'Tugas', kuis: 'Kuis', uh: 'Ulangan Harian', praktik: 'Praktik', proyek: 'Proyek', uts: 'UTS', uas: 'UAS',
});

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * @param {{score:number|null, weight:number}[]} items
 * @returns {number|null} null jika belum ada nilai sama sekali
 */
export function weightedAverage(items) {
  const graded = items.filter((i) => i.score !== null && i.score !== undefined);
  const totalWeight = graded.reduce((s, i) => s + Number(i.weight), 0);
  if (!graded.length || totalWeight === 0) return null;
  return round2(graded.reduce((s, i) => s + Number(i.score) * Number(i.weight), 0) / totalWeight);
}

/** @returns {{ letter: 'A'|'B'|'C'|'D', passed: boolean } | null} */
export function predicate(score, kkm) {
  if (score === null || score === undefined) return null;
  const k = Number(kkm);
  const step = (100 - k) / 3;
  if (score < k) return { letter: 'D', passed: false };
  if (score < k + step) return { letter: 'C', passed: true };
  if (score < k + 2 * step) return { letter: 'B', passed: true };
  return { letter: 'A', passed: true };
}

/** Statistik sederhana untuk satu penilaian */
export function scoreStats(scores, kkm) {
  const vals = scores.filter((s) => s !== null && s !== undefined).map(Number);
  if (!vals.length) return { graded: 0, average: null, highest: null, lowest: null, below_kkm: 0 };
  return {
    graded: vals.length,
    average: round2(vals.reduce((a, b) => a + b, 0) / vals.length),
    highest: Math.max(...vals),
    lowest: Math.min(...vals),
    below_kkm: vals.filter((v) => v < Number(kkm)).length,
  };
}
