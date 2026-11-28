/**
 * Jenis penilaian & bobot bawaan (sama dengan backend utils/grading.js).
 * Nilai `key` sama dengan enum grade_type di database.
 */
export const GRADE_TYPES = [
  { key: 'tugas', label: 'Tugas', weight: 1 },
  { key: 'kuis', label: 'Kuis', weight: 1 },
  { key: 'uh', label: 'Ulangan Harian', short: 'UH', weight: 2 },
  { key: 'praktik', label: 'Praktik', weight: 2 },
  { key: 'proyek', label: 'Proyek', weight: 2 },
  { key: 'uts', label: 'UTS', weight: 3 },
  { key: 'uas', label: 'UAS', weight: 4 },
];

export const GRADE_TYPE_BY_KEY = Object.fromEntries(GRADE_TYPES.map((t) => [t.key, t]));

export const PREDICATE_STYLE = {
  A: 'bg-emerald-400/20 text-emerald-200',
  B: 'bg-sky-400/20 text-sky-200',
  C: 'bg-amber-400/20 text-amber-200',
  D: 'bg-rose-400/20 text-rose-200',
};
