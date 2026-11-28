/**
 * Status presensi — urutan, label & warna dipakai konsisten di seluruh UI.
 * Nilai `key` sama dengan enum attendance_status di database.
 */
export const ATTENDANCE_STATUSES = [
  { key: 'hadir', label: 'Hadir', short: 'H', chip: 'bg-emerald-500 text-white', soft: 'bg-emerald-400/15 text-emerald-200' },
  { key: 'terlambat', label: 'Terlambat', short: 'T', chip: 'bg-lime-500 text-lime-950', soft: 'bg-lime-400/15 text-lime-200' },
  { key: 'sakit', label: 'Sakit', short: 'S', chip: 'bg-sky-500 text-white', soft: 'bg-sky-400/15 text-sky-200' },
  { key: 'izin', label: 'Izin', short: 'I', chip: 'bg-amber-400 text-amber-950', soft: 'bg-amber-400/15 text-amber-200' },
  { key: 'alpa', label: 'Alpa', short: 'A', chip: 'bg-rose-500 text-white', soft: 'bg-rose-400/15 text-rose-200' },
  { key: 'bolos', label: 'Bolos', short: 'B', chip: 'bg-fuchsia-600 text-white', soft: 'bg-fuchsia-400/15 text-fuchsia-200' },
];

export const STATUS_BY_KEY = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s.key, s]));

/** Status yang memicu WhatsApp ke orang tua (sama dengan backend) */
export const NOTIFIABLE = ['alpa', 'bolos'];
