/**
 * Daftar perangkat yang sedang login + tombol untuk mengakhiri sesi.
 * Contoh pemakaian React Query (server state) — tidak disimpan di store global.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Laptop, Smartphone, X } from 'lucide-react';
import { fetchSessions, revokeSession } from '../api';
import { getSessionId } from '../../../lib/session';
import { Spinner } from '../../../components/ui/Spinner';
import { Alert } from '../../../components/ui/Alert';

const formatDateTime = (iso) => new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(iso));

export function SessionList() {
  const qc = useQueryClient();
  const { data: sessions, isPending, error } = useQuery({ queryKey: ['auth', 'sessions'], queryFn: fetchSessions });
  const revoke = useMutation({
    mutationFn: revokeSession,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['auth', 'sessions'] }),
  });

  if (isPending) return <div className="grid place-items-center py-6"><Spinner /></div>;
  if (error) return <Alert type="error">{error.message}</Alert>;

  return (
    <ul className="divide-y divide-white/10">
      {sessions.map((s) => {
        const Icon = /Android|iOS|Aplikasi/.test(s.device_name ?? '') ? Smartphone : Laptop;
        const isCurrent = s.session_id === getSessionId();
        return (
          <li key={s.session_id} className="flex items-center gap-3 py-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/10">
              <Icon aria-hidden className="size-5 text-sky-300" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-medium">
                <span className="truncate">{s.device_name || 'Perangkat tidak dikenal'}</span>
                {isCurrent && (
                  <span className="shrink-0 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                    Perangkat ini
                  </span>
                )}
              </p>
              <p className="truncate text-xs text-white/50">
                {s.ip_address} · aktif {formatDateTime(s.last_refreshed_at)}
              </p>
            </div>
            {/* Sesi sendiri diakhiri lewat tombol Logout, bukan dari sini */}
            {!isCurrent && (
            <button
              type="button"
              onClick={() => revoke.mutate(s.session_id)}
              disabled={revoke.isPending}
              aria-label={`Akhiri sesi ${s.device_name ?? ''}`}
              className="grid size-9 place-items-center rounded-xl text-white/60 hover:bg-rose-500/20 hover:text-rose-200"
            >
              <X className="size-4" />
            </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
