import { cn } from '../../lib/cn';

export function GlassCard({ as: Tag = 'div', className, children, ...props }) {
  return (
    <Tag className={cn('glass rounded-3xl', className)} {...props}>
      {children}
    </Tag>
  );
}
