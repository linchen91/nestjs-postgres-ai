import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const target = 'http://localhost:3000';

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/auth': target,
      '/users': target,
      '/devices': target,
      '/roles': target,
      '/news': target,
      '/ai': target,
      '/events': { target, ws: true },
    },
  },
});
