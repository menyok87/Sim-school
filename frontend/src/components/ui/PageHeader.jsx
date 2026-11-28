/**
 * App bar untuk halaman detail layar penuh: tombol kembali, judul, subjudul, aksi kanan.
 */
import { useNavigate } from 'react-router';
import { ArrowLeft } from 'lucide-react';

export function PageHeader({ title, subtitle, backTo, action }) {
  const navigate = useNavigate();
  return (
    <header className="pt-safe sticky top-0 z-20 flex items-center gap-2 border-b border-white/10 bg-brand-900/70 px-2 pb-2 backdrop-blur-xl">
      <button type="button" onClick={() => (backTo ? navigate(backTo) : navigate(-1))} aria-label="Kembali"
        className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10">
        <ArrowLeft className="size-5" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{title}</p>
        {subtitle && <p className="truncate text-xs text-white/60">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
