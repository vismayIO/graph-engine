import { defineConfig } from 'vite';

// Module worker support (spec:25) + source maps for debugging.
export default defineConfig({
  worker: { format: 'es' },
  build: { sourcemap: true, target: 'es2022' },
});
