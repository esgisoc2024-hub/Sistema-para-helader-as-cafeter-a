import { defineConfig } from 'vite';

// base './' permite subir la carpeta dist a cualquier hosting (Vercel, Hostinger, Netlify).
export default defineConfig({
  base: './',
  server: { host: true },
  build: { chunkSizeWarningLimit: 700 }, // three.js pesa; se carga aparte y después del texto
});
