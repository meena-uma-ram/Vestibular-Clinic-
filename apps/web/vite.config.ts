import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // the main chunk holds React and the clinical engine; the eye tracker, learning content,
  // patient app and account pages load on demand
  build: { chunkSizeWarningLimit: 600 },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } },
});
