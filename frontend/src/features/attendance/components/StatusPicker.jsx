/**
 * Pilihan status presensi berupa 6 chip besar (mudah ditekan jempol di HP).
 * Berperilaku seperti radio group untuk aksesibilitas.
 */
import { ATTENDANCE_STATUSES } from '../../../constants/attendanceStatus';
import { cn } from '../../../lib/cn';

export function StatusPicker({ value, onChange, name }) {
  return (
    <div role="radiogroup" aria-label={`Status presensi ${name}`} className="grid grid-cols-6 gap-1.5">
      {ATTENDANCE_STATUSES.map((s) => {
        const active = value === s.key;
        return (
          <button
            key={s.key}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={s.label}
            title={s.label}
            onClick={() => onChange(s.key)}
            className={cn(
              'flex h-11 flex-col items-center justify-center rounded-xl text-sm font-bold transition active:scale-95',
              active ? `${s.chip} shadow-md` : 'bg-white/8 text-white/55 hover:bg-white/15',
            )}
          >
            {s.short}
            <span className="text-[9px] font-medium leading-none opacity-80">{s.label}</span>
          </button>
        );
      })}
    </div>
  );
}
