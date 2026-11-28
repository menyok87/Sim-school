import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Saat development, request /api diteruskan ke backend -> tidak perlu urus CORS
    proxy: { '/api': 'http://localhost:4000' },
  },
});
