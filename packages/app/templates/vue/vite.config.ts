import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  // The folder of the app on the domain, such as '/docs/'.
  base: '/',
  plugins: [vue()],
});
