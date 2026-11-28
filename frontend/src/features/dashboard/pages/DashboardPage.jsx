/**
 * Beranda — konten menyesuaikan role. Menu yang modulnya belum dibuat
 * ditandai "Segera" dan akan diisi pada tahap berikutnya.
 */
import {
  BookOpen, CalendarDays, ClipboardCheck, GraduationCap, Receipt, School, Users, Wallet,
} from 'lucide-react';
import { useAuthStore } from '../../auth/store';
import { ROLE_LABEL } from '../../../constants/roles';
import { GlassCard } from '../../../components/ui/GlassCard';

const MENUS = {
  admin: [
    { label: 'Pengguna', icon: Users },
    { label: 'Kelas & Jurusan', icon: School },
    { label: 'Mata Pelajaran', icon: BookOpen },
    { label: 'Jadwal', icon: CalendarDays },
    { label: 'Rekap Presensi', icon: ClipboardCheck },
    { label: 'Keuangan', icon: Wallet },
  ],
  guru: [
    { label: 'Isi Presensi', icon: ClipboardCheck },
    { label: 'Jadwal Mengajar', icon: CalendarDays },
    { label: 'Input Nilai', icon: GraduationCap },
    { label: 'Kelas Saya', icon: School },
  ],
  siswa: [
    { label: 'Jadwal', icon: CalendarDays },
    { label: 'Presensi Saya', icon: ClipboardCheck },
    { label: 'Nilai', icon: GraduationCap },
    { label: 'Tagihan', icon: Receipt },
  ],
  orang_tua: [
    { label: 'Presensi Anak', icon: ClipboardCheck },
    { label: 'Nilai Anak', icon: GraduationCap },
    { label: 'Tagihan SPP', icon: Receipt },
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
  const menus = MENUS[user.role] ?? [];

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
          {menus.map(({ label, icon: Icon }) => (
            <li key={label}>
              <GlassCard className="flex h-full flex-col items-start gap-3 p-4">
                <div className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-500/60 to-sky-500/60">
                  <Icon aria-hidden className="size-5" />
                </div>
                <div>
                  <p className="font-semibold leading-tight">{label}</p>
                  <p className="mt-0.5 text-xs text-white/40">Segera hadir</p>
                </div>
              </GlassCard>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
