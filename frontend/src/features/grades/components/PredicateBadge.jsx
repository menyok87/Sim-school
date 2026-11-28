import { PREDICATE_STYLE } from '../../../constants/gradeTypes';
import { cn } from '../../../lib/cn';

/** Badge predikat A/B/C/D; "–" jika belum ada nilai */
export function PredicateBadge({ predicate, className, withLabel = false }) {
  if (!predicate) {
    return <span className={cn('rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/50', className)}>–</span>;
  }
  return (
    <span className={cn('whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold', PREDICATE_STYLE[predicate.letter], className)}
      title={predicate.passed ? 'Tuntas' : 'Belum tuntas (di bawah KKM)'}>
      {predicate.letter}{withLabel && ` · ${predicate.passed ? 'Tuntas' : 'Belum tuntas'}`}
    </span>
  );
}
