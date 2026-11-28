/** Gabungkan className kondisional: cn('a', cond && 'b') */
export const cn = (...classes) => classes.filter(Boolean).join(' ');
