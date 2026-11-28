/**
 * Profil & keamanan akun: info akun, ganti password, perangkat yang login, logout.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../store';
import { ROLE_LABEL } from '../../../constants/roles';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Button } from '../../../components/ui/Button';
import { ChangePasswordForm } from '../components/ChangePasswordForm';
import { SessionList } from '../components/SessionList';

function Section({ title, children }) {
  return (
    <GlassCard as="section" className="p-5">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </GlassCard>
  );
}

export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const logoutAll = useAuthStore((s) => s.logoutAll);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(null);

  const run = (key, fn) => async () => {
    setBusy(key);
    try { await fn(); } finally { setBusy(null); }
  };

  const initials = user.name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  return (
    <div className="space-y-5">
      <GlassCard className="flex items-center gap-4 p-5">
        <div className="grid size-16 shrink-0 place-items-center rounded-3xl bg-gradient-to-br from-brand-500 to-sky-500 text-xl font-bold">
          {initials}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{user.name}</h1>
          <p className="truncate text-sm text-white/60">@{user.username}{user.email ? ` · ${user.email}` : ''}</p>
          <p className="mt-1 text-xs font-semibold text-sky-200">{ROLE_LABEL[user.role]}</p>
        </div>
      </GlassCard>

      <Section title="Ganti Password">
        {/* Setelah ganti password, sesi lain dicabut -> segarkan daftar perangkat */}
        <ChangePasswordForm onDone={() => qc.invalidateQueries({ queryKey: ['auth', 'sessions'] })} />
      </Section>

      <Section title="Perangkat yang Login">
        <SessionList />
      </Section>

      <div className="space-y-3">
        <Button variant="glass" className="w-full" loading={busy === 'logout'} onClick={run('logout', logout)}>
          <LogOut aria-hidden className="size-4" /> Keluar
        </Button>
        <Button variant="danger" className="w-full" loading={busy === 'all'} onClick={run('all', logoutAll)}>
          <ShieldAlert aria-hidden className="size-4" /> Keluar dari semua perangkat
        </Button>
      </div>
    </div>
  );
}
