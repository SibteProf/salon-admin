import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../salon-spotter/src'),
    },
  },
  build: {
    outDir: './dist',
    emptyOutDir: true,
  },
});
