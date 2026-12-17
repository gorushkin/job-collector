import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const workspaceRoot = fileURLToPath(new URL('../..', import.meta.url));
const basePath = '/job-collector/';

export default defineConfig(() => {
  const env = loadEnv('dev', workspaceRoot, 'API_PROXY_TARGET');

  return {
    base: basePath,
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      proxy: {
        [`${basePath}api`]: {
          target: env.API_PROXY_TARGET || 'http://localhost:3000',
          changeOrigin: true,
          rewrite: (path) => path.replace(basePath, '/'),
        },
      },
    },
  };
});
