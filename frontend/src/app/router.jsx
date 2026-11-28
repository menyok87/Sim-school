/**
 * Definisi route. Halaman di-lazy-load agar bundle awal kecil (penting untuk APK
 * & koneksi seluler). Tambahkan route modul baru di dalam ProtectedRoute,
 * contoh: { path: 'presensi', element: <TakeAttendancePage />, ... roles: ['guru'] }
 */
import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { GuestRoute, ProtectedRoute, SplashScreen } from './guards';
import MobileLayout from '../layouts/MobileLayout';

const LoginPage = lazy(() => import('../features/auth/pages/LoginPage'));
const DashboardPage = lazy(() => import('../features/dashboard/pages/DashboardPage'));
const ProfilePage = lazy(() => import('../features/auth/pages/ProfilePage'));

const page = (Component) => (
  <Suspense fallback={<SplashScreen />}><Component /></Suspense>
);

export const router = createBrowserRouter([
  {
    element: <GuestRoute />,
    children: [{ path: '/login', element: page(LoginPage) }],
  },
  {
    element: <ProtectedRoute />,
    children: [{
      element: <MobileLayout />,
      children: [
        { index: true, element: page(DashboardPage) },
        { path: 'profil', element: page(ProfilePage) },
      ],
    }],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
