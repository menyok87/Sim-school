/**
 * Bottom sheet modal (gaya Material/Flutter). Di layar lebar tampil sebagai dialog.
 * Tutup dengan tombol X, klik latar, atau Escape.
 */
import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

export function BottomSheet({ title, onClose, children }) {
  const titleId = useId();

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // cegah halaman di belakang ikut ter-scroll
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="pb-safe max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] border border-white/15 bg-brand-900/95 p-6 sm:rounded-[2rem]"
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 id={titleId} className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-9 place-items-center rounded-full hover:bg-white/10">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
