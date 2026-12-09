import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import type { Plugin } from 'vite';

/**
 * Gives every build an id: compiled into the app as __BUILD_ID__ and written
 * to version.json next to index.html, so a running app can find out that a
 * newer build has been deployed (see src/lib/buildVersion.ts).
 */
function buildVersion(buildId: string): Plugin {
  return {
    name: 'build-version',
    config: () => ({ define: { __BUILD_ID__: JSON.stringify(buildId) } }),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ buildId }) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const basePath = process.env.VITE_BASE_PATH || '/';
  // The dev server has no builds to tell apart
  const buildId = mode === 'development' ? 'dev' : Date.now().toString(36);

  return {
    base: basePath,
    plugins: [react(), buildVersion(buildId)],
    resolve: {
      alias: {
        '@shared': path.resolve(__dirname, '../shared'),
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
        },
        '/socket.io': {
          target: 'http://localhost:3001',
          ws: true,
        },
      },
    },
  };
});
