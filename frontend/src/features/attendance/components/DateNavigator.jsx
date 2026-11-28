/**
 * Pemilih tanggal: tombol hari sebelumnya / berikutnya + input tanggal.
 * Tanggal di masa depan tidak bisa dipilih (presensi tidak boleh diisi di muka).
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, formatDate, todayWIB } from '../../../lib/date';

export function DateNavigator({ value, onChange }) {
  const today = todayWIB();
  const isToday = value === today;

  const navBtn = 'grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10 transition hover:bg-white/15 active:scale-95 disabled:opacity-30';

  return (
    <div className="glass flex items-center gap-2 rounded-3xl p-2">
      <button type="button" className={navBtn} onClick={() => onChange(addDays(value, -1))} aria-label="Hari sebelumnya">
        <ChevronLeft className="size-5" />
      </button>

      <label className="relative min-w-0 flex-1 cursor-pointer text-center">
        <span className="block truncate font-semibold">{formatDate(value)}</span>
        <span className="block text-xs text-white/50">{isToday ? 'Hari ini' : 'Ketuk untuk ganti tanggal'}</span>
        {/* Input asli transparan di atas teks: memunculkan date picker native di Android */}
        <input
          type="date"
          value={value}
          max={today}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          aria-label="Pilih tanggal"
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>

      <button type="button" className={navBtn} onClick={() => onChange(addDays(value, 1))} disabled={isToday} aria-label="Hari berikutnya">
        <ChevronRight className="size-5" />
      </button>
    </div>
  );
}
