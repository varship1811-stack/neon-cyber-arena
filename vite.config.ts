import { defineConfig } from 'vite';

export default defineConfig(() => {
  const base = process.env.VITE_BASE || './';
  return {
    base,
    build: {
      outDir: 'dist',
      sourcemap: false,
      minify: 'esbuild',
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
    },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  };
});
