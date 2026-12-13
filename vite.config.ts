import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // caminhos relativos: o build (dist/) pode ser aberto em qualquer pasta/servidor local
  base: './',
});
