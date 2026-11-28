import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '../../lib/cn';

const STYLES = {
  error: ['border-rose-400/40 bg-rose-500/15 text-rose-100', AlertCircle],
  success: ['border-emerald-400/40 bg-emerald-500/15 text-emerald-100', CheckCircle2],
  info: ['border-sky-400/40 bg-sky-500/15 text-sky-100', Info],
};

export function Alert({ type = 'info', children, className }) {
  const [style, Icon] = STYLES[type];
  return (
    <div role={type === 'error' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-2xl border p-3.5 text-sm', style, className)}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
