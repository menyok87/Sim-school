/**
 * Layout utama setelah login: app bar di atas + bottom navigation (gaya Flutter/Material 3).
 * Di layar lebar konten dibatasi max-w agar tetap nyaman dibaca.
 */
import { NavLink, Outlet } from 'react-router';
import { ClipboardCheck, GraduationCap, Home, Receipt, ScanLine, UserRound, Wallet } from 'lucide-react';
import { useAuthStore } from '../features/auth/store';
import { cn } from '../lib/cn';

/** Menu bottom nav per role: guru/admin mengisi presensi, siswa/ortu melihat riwayat */
function navFor(role) {
  const attendance = ['admin', 'guru'].includes(role)
    ? { to: '/presensi', label: 'Presensi', icon: ClipboardCheck }
    : { to: '/riwayat-presensi', label: 'Presensi', icon: ClipboardCheck };
  const finance = {
    admin: { to: '/keuangan', label: 'Keuangan', icon: Wallet },
    siswa: { to: '/tagihan', label: 'Tagihan', icon: Receipt },
    orang_tua: { to: '/tagihan', label: 'Tagihan', icon: Receipt },
  }[role];
  return [
    { to: '/', label: 'Beranda', icon: Home, end: true },
    // Siswa: tombol Scan presensi selalu dekat dengan jempol
    ...(role === 'siswa' ? [{ to: '/scan', label: 'Scan', icon: ScanLine }] : []),
    attendance,
    // Nilai: guru/admin menginput, orang tua melihat. Siswa membuka lewat menu Beranda
    // (navigasi bawahnya sudah 5 tab: Beranda, Scan, Presensi, Tagihan, Profil).
    ...(role === 'siswa' ? [] : [{ to: role === 'orang_tua' ? '/nilai-saya' : '/nilai', label: 'Nilai', icon: GraduationCap }]),
    ...(finance ? [finance] : []),
    { to: '/profil', label: 'Profil', icon: UserRound },
  ];
}

export default function MobileLayout() {
  const role = useAuthStore((s) => s.user.role);
  const NAV = navFor(role);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-10 border-b border-white/10 bg-brand-900/60 px-5 pb-3 backdrop-blur-xl">
        <p className="mx-auto max-w-2xl text-lg font-bold tracking-tight">SIM Sekolah</p>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-5 pb-28">
        <Outlet />
      </main>

      <nav
        aria-label="Navigasi utama"
        className="pb-safe fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-brand-900/70 pt-2 backdrop-blur-xl"
      >
        <ul className="mx-auto flex max-w-md justify-around">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} className="group flex flex-col items-center gap-1 px-2 py-1 text-xs">
                {({ isActive }) => (
                  <>
                    <span className={cn(
                      'grid h-8 w-14 place-items-center rounded-full transition',
                      isActive ? 'bg-sky-400/25 text-sky-200' : 'text-white/60 group-hover:bg-white/10',
                    )}
                    >
                      <Icon aria-hidden className="size-5" />
                    </span>
                    <span className={isActive ? 'font-semibold text-white' : 'text-white/60'}>{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
