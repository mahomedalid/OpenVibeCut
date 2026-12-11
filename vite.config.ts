import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [react()], build: { outDir: 'dist', chunkSizeWarningLimit: 1500, rollupOptions: { input: { index: 'index.html', studio: 'studio.html' } } } });
