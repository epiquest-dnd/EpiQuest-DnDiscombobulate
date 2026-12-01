import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import VueRouter from 'vue-router/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    VueRouter({
      root: fileURLToPath(new URL('.', import.meta.url)),
      routesFolder: fileURLToPath(new URL('./src/pages', import.meta.url)),
      dts: fileURLToPath(new URL('./src/typed-router.d.ts', import.meta.url)),
    }),
    vue(),
  ],
  server: {
    // En développement, les appels à l'API partent vers le serveur Express local.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  test: {
    environment: 'jsdom',
  },
});
