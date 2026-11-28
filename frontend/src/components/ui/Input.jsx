import { forwardRef, useId } from 'react';
import { cn } from '../../lib/cn';

/**
 * Text field dengan label, ikon di kiri, elemen opsional di kanan & pesan error.
 * forwardRef agar bisa langsung dipakai react-hook-form: <Input {...register('x')} />
 */
export const Input = forwardRef(function Input(
  { label, icon: Icon, trailing, error, className, id, ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-white/80">
          {label}
        </label>
      )}
      <div
        className={cn(
          'flex h-12 items-center gap-3 rounded-2xl border bg-white/5 px-4 transition',
          'focus-within:bg-white/10 focus-within:ring-2',
          error ? 'border-rose-400/70 focus-within:ring-rose-400/40' : 'border-white/15 focus-within:ring-sky-400/40',
        )}
      >
        {Icon && <Icon aria-hidden className="size-5 shrink-0 text-white/50" />}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="h-full w-full min-w-0 bg-transparent text-base text-white placeholder:text-white/40 focus:outline-none"
          {...props}
        />
        {trailing}
      </div>
      {error && <p id={errorId} className="mt-1.5 text-sm text-rose-300">{error}</p>}
    </div>
  );
});
