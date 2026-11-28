/**
 * Halaman login — mobile-first, glassmorphism.
 * Login dengan username ATAU email. Validasi form memakai Zod (sama seperti backend).
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocation, useNavigate } from 'react-router';
import { Eye, EyeOff, GraduationCap, Lock, User } from 'lucide-react';
import { useAuthStore } from '../store';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { GlassCard } from '../../../components/ui/GlassCard';
import { Alert } from '../../../components/ui/Alert';

const schema = z.object({
  identifier: z.string().trim().min(1, 'Username atau email wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
});

export default function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const notice = useAuthStore((s) => s.notice);
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState(null);

  const {
    register, handleSubmit, setFocus, resetField, formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { identifier: '', password: '' } });

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      await login(values);
      // Kembali ke halaman yang tadi ingin dibuka sebelum diarahkan ke login
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setServerError(err);
      if (err.code === 'INVALID_CREDENTIALS') {
        resetField('password');
        setFocus('password');
      }
    }
  };

  return (
    <main className="pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <header className="mb-8 text-center">
          <div className="glass mx-auto mb-5 grid size-20 place-items-center rounded-[1.75rem]">
            <GraduationCap aria-hidden className="size-10 text-sky-300" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">SIM Sekolah</h1>
          <p className="mt-1.5 text-white/60">Masuk untuk melanjutkan</p>
        </header>

        <GlassCard className="p-6">
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            {notice && !serverError && <Alert type="info">{notice}</Alert>}
            {serverError && (
              <Alert type={serverError.code === 'ACCOUNT_LOCKED' ? 'info' : 'error'}>{serverError.message}</Alert>
            )}

            <Input
              label="Username atau Email"
              icon={User}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="contoh: budi atau budi@sekolah.sch.id"
              error={errors.identifier?.message}
              {...register('identifier')}
            />

            <Input
              label="Password"
              icon={Lock}
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              error={errors.password?.message}
              trailing={(
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="-mr-1 grid size-9 place-items-center rounded-xl text-white/60 hover:bg-white/10 hover:text-white"
                >
                  {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              )}
              {...register('password')}
            />

            <Button type="submit" loading={isSubmitting} className="mt-2 w-full">
              {isSubmitting ? 'Memproses…' : 'Masuk'}
            </Button>
          </form>
        </GlassCard>

        <p className="mt-6 text-center text-sm text-white/50">
          Lupa password? Hubungi admin atau wali kelas Anda.
        </p>
      </div>
    </main>
  );
}
