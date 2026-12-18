import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' faz o painel funcionar em https://<dono>.github.io/<repo>/ sem saber o nome do repo.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@antv') || id.includes('@ant-design/plots')) return 'graficos';
          if (id.includes('node_modules')) return 'base';
        },
      },
    },
  },
});
