/**
 * Route guard.
 *  - ProtectedRoute : wajib login; opsional batasi role.
 *  - GuestRoute     : hanya untuk yang BELUM login (halaman login).
 *
 * Catatan: guard di frontend hanya untuk UX. Keamanan sesungguhnya tetap
 * di backend (authenticate + authorize di setiap endpoint).
 */
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuthStore } from '../features/auth/store';
import { Spinner } from '../components/ui/Spinner';

export function SplashScreen() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner className="size-8 text-sky-300" />
    </div>
  );
}

export function ProtectedRoute({ roles }) {
  const { status, user } = useAuthStore();
  const location = useLocation();

  if (status === 'booting') return <SplashScreen />;
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}

export function GuestRoute() {
  const status = useAuthStore((s) => s.status);
  if (status === 'booting') return <SplashScreen />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <Outlet />;
}
