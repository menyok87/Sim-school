import { cn } from '../../lib/cn';

export function Spinner({ className }) {
  return (
    <span
      role="status"
      aria-label="Memuat"
      className={cn('inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent', className)}
    />
  );
}
