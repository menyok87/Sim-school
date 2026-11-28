import { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import { router } from './app/router';
import { useAuthStore } from './features/auth/store';

export default function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  // Pulihkan sesi sekali saat aplikasi dibuka
  useEffect(() => { bootstrap(); }, [bootstrap]);

  return <RouterProvider router={router} />;
}
