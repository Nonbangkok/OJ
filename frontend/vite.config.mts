import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

/**
 * Every page load starts with /me and /site-config (index.tsx warms them).
 * Preloading them from the HTML starts both while the entry script is still
 * downloading instead of after it runs; the app's own requests then take the
 * preloaded responses. Matching needs the same URL and credentials mode, so
 * the paths follow the API base and the links use credentials like axios.
 */
const bootPreloads = (apiUrl: string): Plugin => ({
  name: 'oj-boot-preloads',
  transformIndexHtml: () => ['/me', '/site-config'].map((path) => ({
    tag: 'link',
    attrs: { rel: 'preload', href: `${apiUrl}${path}`, as: 'fetch', crossorigin: 'use-credentials' },
    injectTo: 'head' as const,
  })),
});

export default defineConfig(({ mode }) => {
  // Only the REACT_APP_* variables are read from the environment / .env files.
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_');
  const apiUrl = env.REACT_APP_API_URL ?? '/api';

  return {
    plugins: [react(), bootPreloads(apiUrl)],
    // `define` (instead of `import.meta.env`) keeps the app source and Jest reading
    // `process.env.REACT_APP_*`, and keeps the compose/CI build-arg names unchanged.
    // API URL: set (even to "") is used as is; fully unset falls back to '/api'.
    // Large-upload URL: unset stays `undefined`.
    define: {
      'process.env.REACT_APP_API_URL': JSON.stringify(apiUrl),
      'process.env.REACT_APP_LARGE_UPLOAD_API_URL':
        env.REACT_APP_LARGE_UPLOAD_API_URL === undefined
          ? 'undefined'
          : JSON.stringify(env.REACT_APP_LARGE_UPLOAD_API_URL),
    },
    server: {
      port: 3000,
      // :8080 is the compose stack's nginx reverse proxy (HTTP_PORT=8080), which
      // strips `/api` before the backend; the dev proxy forwards the path unchanged.
      proxy: {
        '/api': { target: 'http://localhost:8080', changeOrigin: true },
      },
    },
    build: {
      outDir: 'build',
      emptyOutDir: true,
      sourcemap: true,
      // Never inline fonts: as base64 they would sit in the render-blocking entry CSS,
      // and the browser fetches only the unicode-range subsets a page uses anyway.
      assetsInlineLimit: (file: string) => (/\.woff2?$/.test(file) ? false : undefined),
      target: ['es2020', 'chrome87', 'safari14', 'firefox78', 'edge88'],
    },
  };
});
