/**
 * Definisi route. Halaman di-lazy-load agar bundle awal kecil (penting untuk APK
 * & koneksi seluler). Tambahkan route modul baru di dalam ProtectedRoute,
 * dibungkus <ProtectedRoute roles={[...]} /> bila hanya untuk role tertentu.
 */
import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { GuestRoute, ProtectedRoute, SplashScreen } from './guards';
import { ROLES } from '../constants/roles';
import MobileLayout from '../layouts/MobileLayout';

const LoginPage = lazy(() => import('../features/auth/pages/LoginPage'));
const DashboardPage = lazy(() => import('../features/dashboard/pages/DashboardPage'));
const ProfilePage = lazy(() => import('../features/auth/pages/ProfilePage'));
const ScheduleListPage = lazy(() => import('../features/attendance/pages/ScheduleListPage'));
const AttendanceSheetPage = lazy(() => import('../features/attendance/pages/AttendanceSheetPage'));
const AttendanceHistoryPage = lazy(() => import('../features/attendance/pages/AttendanceHistoryPage'));
const QrSessionPage = lazy(() => import('../features/checkin/pages/QrSessionPage'));
const ScanPage = lazy(() => import('../features/checkin/pages/ScanPage'));
const InvoiceListPage = lazy(() => import('../features/finance/pages/InvoiceListPage'));
const InvoiceDetailPage = lazy(() => import('../features/finance/pages/InvoiceDetailPage'));
const FinanceAdminPage = lazy(() => import('../features/finance/pages/FinanceAdminPage'));
const TeachingListPage = lazy(() => import('../features/grades/pages/TeachingListPage'));
const ClassSubjectPage = lazy(() => import('../features/grades/pages/ClassSubjectPage'));
const ScoreSheetPage = lazy(() => import('../features/grades/pages/ScoreSheetPage'));
const StudentGradesPage = lazy(() => import('../features/grades/pages/StudentGradesPage'));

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
        {
          element: <ProtectedRoute roles={[ROLES.ADMIN, ROLES.GURU]} />,
          children: [
            { path: 'presensi', element: page(ScheduleListPage) },
            { path: 'nilai', element: page(TeachingListPage) },
          ],
        },
        {
          element: <ProtectedRoute roles={[ROLES.SISWA, ROLES.ORANG_TUA]} />,
          children: [
            { path: 'riwayat-presensi', element: page(AttendanceHistoryPage) },
            { path: 'tagihan', element: page(InvoiceListPage) },
            { path: 'nilai-saya', element: page(StudentGradesPage) },
          ],
        },
        {
          element: <ProtectedRoute roles={[ROLES.ADMIN]} />,
          children: [{ path: 'keuangan', element: page(FinanceAdminPage) }],
        },
      ],
    }],
  },
  {
    // Halaman detail layar penuh (tanpa bottom nav), seperti "push route" di Flutter
    element: <ProtectedRoute roles={[ROLES.ADMIN, ROLES.GURU]} />,
    children: [
      { path: '/presensi/:scheduleId', element: page(AttendanceSheetPage) },
      { path: '/presensi/:scheduleId/qr', element: page(QrSessionPage) },
      { path: '/nilai/:classId/:subjectId', element: page(ClassSubjectPage) },
      { path: '/nilai/penilaian/:id', element: page(ScoreSheetPage) },
    ],
  },
  {
    element: <ProtectedRoute roles={[ROLES.SISWA]} />,
    children: [{ path: '/scan', element: page(ScanPage) }],
  },
  {
    element: <ProtectedRoute roles={[ROLES.ADMIN, ROLES.SISWA, ROLES.ORANG_TUA]} />,
    children: [{ path: '/tagihan/:id', element: page(InvoiceDetailPage) }],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
