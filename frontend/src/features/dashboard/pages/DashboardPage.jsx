/**
 * Beranda — konten menyesuaikan role. Menu yang modulnya belum dibuat
 * ditandai "Segera" dan akan diisi pada tahap berikutnya.
 */
import {
  ScanLine, BookOpen, CalendarDays, ClipboardCheck, GraduationCap, Receipt, School, Users, Wallet,
} from 'lucide-react';
import { Link } from 'react-router';
import { useAuthStore } from '../../auth/store';
import { ROLE_LABEL } from '../../../constants/roles';
import { GlassCard } from '../../../components/ui/GlassCard';
import { cn } from '../../../lib/cn';

const MENUS = {
  admin: [
    { label: 'Pengguna', icon: Users },
    { label: 'Kelas & Jurusan', icon: School },
    { label: 'Nilai', icon: GraduationCap, to: '/nilai' },
    { label: 'Mata Pelajaran', icon: BookOpen },
    { label: 'Jadwal', icon: CalendarDays },
    { label: 'Presensi', icon: ClipboardCheck, to: '/presensi' },
    { label: 'Keuangan', icon: Wallet, to: '/keuangan' },
  ],
  guru: [
    { label: 'Isi Presensi', icon: ClipboardCheck, to: '/presensi' },
    { label: 'Jadwal Mengajar', icon: CalendarDays },
    { label: 'Input Nilai', icon: GraduationCap, to: '/nilai' },
    { label: 'Kelas Saya', icon: School },
  ],
  siswa: [
    { label: 'Scan Presensi', icon: ScanLine, to: '/scan' },
    { label: 'Jadwal', icon: CalendarDays },
    { label: 'Presensi Saya', icon: ClipboardCheck, to: '/riwayat-presensi' },
    { label: 'Nilai', icon: GraduationCap, to: '/nilai-saya' },
    { label: 'Tagihan', icon: Receipt, to: '/tagihan' },
  ],
  orang_tua: [
    { label: 'Presensi Anak', icon: ClipboardCheck, to: '/riwayat-presensi' },
    { label: 'Nilai Anak', icon: GraduationCap, to: '/nilai-saya' },
    { label: 'Tagihan SPP', icon: Receipt, to: '/tagihan' },
    { label: 'Jadwal Anak', icon: CalendarDays },
  ],
};

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('id-ID', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Jakarta' }).format(new Date()));
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

/** Ringkasan konteks user berdasarkan profil role dari /auth/me */
function ProfileSummary({ user }) {
  const p = user.profile;
  if (user.role === 'siswa' && p) return <p>Kelas {p.class_name ?? '-'} · NIS {p.nis}</p>;
  if (user.role === 'guru' && p) {
    const wali = p.homeroom_classes?.map((c) => c.name).join(', ');
    return <p>NIP {p.nip ?? '-'}{wali ? ` · Wali kelas ${wali}` : ''}</p>;
  }
  if (user.role === 'orang_tua' && p) {
    return <p>{p.children.length ? `Anak: ${p.children.map((c) => `${c.name} (${c.class_name ?? '-'})`).join(', ')}` : 'Belum ada data anak terhubung'}</p>;
  }
  return <p>{ROLE_LABEL[user.role]}</p>;
}

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  // Menu yang sudah tersedia ditampilkan lebih dulu
  const menus = [...(MENUS[user.role] ?? [])].sort((a, b) => Boolean(b.to) - Boolean(a.to));

  return (
    <div className="space-y-6">
      <GlassCard className="p-5">
        <p className="text-sm text-white/60">{greeting()},</p>
        <h1 className="mt-0.5 text-2xl font-bold">{user.name}</h1>
        <div className="mt-2 text-sm text-white/70"><ProfileSummary user={user} /></div>
        <span className="mt-3 inline-block rounded-full bg-sky-400/20 px-3 py-1 text-xs font-semibold text-sky-200">
          {ROLE_LABEL[user.role]}
        </span>
      </GlassCard>

      <section>
        <h2 className="mb-3 px-1 text-sm font-semibold uppercase tracking-wide text-white/50">Menu</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {menus.map(({ label, icon: Icon, to }) => {
            const content = (
              <>
                <div className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-500/60 to-sky-500/60">
                  <Icon aria-hidden className="size-5" />
                </div>
                <div>
                  <p className="font-semibold leading-tight">{label}</p>
                  <p className={cn('mt-0.5 text-xs', to ? 'text-sky-200/80' : 'text-white/40')}>
                    {to ? 'Buka' : 'Segera hadir'}
                  </p>
                </div>
              </>
            );
            const cardClass = 'glass flex h-full flex-col items-start gap-3 rounded-3xl p-4';
            return (
              <li key={label}>
                {to ? (
                  <Link to={to} className={cn(cardClass, 'transition hover:bg-white/15 active:scale-[0.98]')}>{content}</Link>
                ) : (
                  <div className={cn(cardClass, 'opacity-70')}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
