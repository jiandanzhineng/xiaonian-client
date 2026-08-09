import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';

const developmentInstanceId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
  process.env.XIAONIAN_VITE_INSTANCE_ID || '',
) ? process.env.XIAONIAN_VITE_INSTANCE_ID : '';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    headers: developmentInstanceId ? { 'X-XiaoNian-Dev-Instance': developmentInstanceId } : {},
    proxy: {
      '/api': 'http://127.0.0.1:5280',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
