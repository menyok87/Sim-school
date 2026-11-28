import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, Lock } from 'lucide-react';
import { useAuthStore } from '../store';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Alert } from '../../../components/ui/Alert';

// Aturan sama dengan backend (validators/auth.validator.js)
const schema = z.object({
  current_password: z.string().min(1, 'Password saat ini wajib diisi'),
  new_password: z.string()
    .min(8, 'Minimal 8 karakter')
    .refine((v) => new TextEncoder().encode(v).length <= 72, 'Maksimal 72 byte')
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Harus mengandung huruf dan angka'),
  confirm_password: z.string(),
}).refine((d) => d.new_password === d.confirm_password, {
  message: 'Konfirmasi password tidak sama', path: ['confirm_password'],
});

export function ChangePasswordForm({ onDone }) {
  const changePassword = useAuthStore((s) => s.changePassword);
  const [result, setResult] = useState(null);
  const {
    register, handleSubmit, reset, setError, formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async ({ current_password: currentPassword, new_password: newPassword }) => {
    setResult(null);
    try {
      await changePassword({ current_password: currentPassword, new_password: newPassword });
      reset();
      setResult({ type: 'success', message: 'Password berhasil diganti. Perangkat lain telah di-logout.' });
      onDone?.();
    } catch (err) {
      // Error per-field dari server (mis. password saat ini salah) ditempel ke input terkait
      const fieldErrors = Array.isArray(err.errors) ? err.errors.filter((e) => e.field) : [];
      fieldErrors.forEach((e) => setError(e.field, { message: e.message }));
      if (!fieldErrors.length) setResult({ type: 'error', message: err.message });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {result && <Alert type={result.type}>{result.message}</Alert>}
      <Input label="Password saat ini" type="password" icon={Lock} autoComplete="current-password"
        error={errors.current_password?.message} {...register('current_password')} />
      <Input label="Password baru" type="password" icon={KeyRound} autoComplete="new-password"
        error={errors.new_password?.message} {...register('new_password')} />
      <Input label="Ulangi password baru" type="password" icon={KeyRound} autoComplete="new-password"
        error={errors.confirm_password?.message} {...register('confirm_password')} />
      <Button type="submit" loading={isSubmitting} className="w-full">Simpan password</Button>
    </form>
  );
}
