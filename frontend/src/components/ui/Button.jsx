import { cn } from '../../lib/cn';
import { Spinner } from './Spinner';

const VARIANTS = {
  primary: 'bg-gradient-to-r from-brand-500 to-sky-500 text-white shadow-lg shadow-brand-500/30 hover:brightness-110',
  glass: 'glass text-white hover:bg-white/15',
  danger: 'bg-rose-500/90 text-white hover:bg-rose-500',
  ghost: 'text-white/80 hover:bg-white/10',
};

/**
 * Tombol dengan efek tekan ala Material/Flutter (scale saat ditekan) dan state loading.
 */
export function Button({ variant = 'primary', loading = false, disabled, className, children, ...props }) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cn(
        'inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-5 font-semibold',
        'transition duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}
