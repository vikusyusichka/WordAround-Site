import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { TanStackRouterVite } from '@tanstack/router-plugin/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [
    TanStackRouterVite({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        /* Stable vendor code in its own chunks: an app-only deploy then leaves
           these cached in returning browsers instead of re-downloading ~1.6 MB.
           Only libraries the entry already loads are listed — the lazily
           imported ones (pdf.js, tesseract, mammoth) stay in their own chunks. */
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](@firebase|firebase)[\\/]/.test(id)) return 'vendor-firebase';
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
          if (/[\\/]node_modules[\\/]@phosphor-icons[\\/]/.test(id)) return 'vendor-icons';
          if (/[\\/]node_modules[\\/]@tanstack[\\/]/.test(id)) return 'vendor-tanstack';
          return undefined;
        },
      },
    },
  },
  server: {
    /* Honor an externally assigned port (e.g. preview tooling) — Firebase
       authorized domains are host-only, so any localhost port works. */
    port: Number(process.env.PORT) || 5173,
    strictPort: false,
  },
});
