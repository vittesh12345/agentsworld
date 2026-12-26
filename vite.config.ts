import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
const backend = `127.0.0.1:${process.env.PORT || 8787}`;
export default defineConfig({
  plugins: [react()],
  // Only the page is built here. Nothing in src/ or engine/ reads the environment, and no variable is exposed to it.
  envPrefix: 'FIRST_SOCIETY_PUBLIC_',
  server: { host: '127.0.0.1', port: 5173, proxy: { '/ws': { target: `ws://${backend}`, ws: true }, '/api': `http://${backend}` } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
