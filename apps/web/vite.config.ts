import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 750,
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 40,
            },
            {
              name: 'three-core',
              test: /node_modules[\\/]three[\\/]/,
              priority: 30,
            },
            {
              name: 'r3f-fiber',
              test: /node_modules[\\/]@react-three[\\/]fiber[\\/]/,
              priority: 20,
            },
            {
              name: 'r3f-drei',
              test: /node_modules[\\/](@react-three[\\/]drei|three-stdlib)[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
});
