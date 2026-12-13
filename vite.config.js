import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  root: 'www',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'www/index.html'),
        oauth: resolve(process.cwd(), 'www/oauth.html')
      }
    }
  }
});
