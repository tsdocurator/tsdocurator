import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // The folder of the app on the domain, such as '/docs/'.
  base: '/',
  plugins: [react()],
});
