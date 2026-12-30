/** @file Vite build and dev-server configuration. */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    // Keep everything as external files so the strict CSP (no inline scripts) holds.
    assetsInlineLimit: 0,
  },
});
