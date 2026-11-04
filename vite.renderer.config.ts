import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// https://vitejs.dev/config
export default defineConfig({
  plugins: [vue()],
  server: {
    watch: {
      // Packaging writes and locks large files here; only source changes
      // should trigger HMR, never installer output or generated bundles.
      ignored: ['**/out/**', '**/.vite/**'],
    },
  },
});
