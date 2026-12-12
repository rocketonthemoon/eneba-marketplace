import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // `@/` is `src/` (project-structure.md §3.2); tsconfig.json has the same alias.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // In development the API runs on :8080; the browser still sees one origin,
    // as it does on Render through the /api rewrite.
    proxy: { '/api': 'http://localhost:8080' },
  },
});
