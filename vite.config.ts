import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
export default defineConfig(({ mode }) => ({ plugins: [react()], base: mode === 'preview' ? './' : '/', server: { allowedHosts: true }, build: { target: 'es2022', chunkSizeWarningLimit: 700, assetsInlineLimit: mode === 'preview' ? 60000 : 4096 } }));
