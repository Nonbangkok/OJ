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

/**
 * Icon weights the app renders (the default `regular`, plus `bold` and `fill`).
 * Kept in step with src by tests/design/iconWeights.test.ts.
 */
export const PHOSPHOR_WEIGHTS = ['regular', 'bold', 'fill'];

/**
 * Each Phosphor icon module defines all six weights; the app renders three.
 * Drop the others from every icon file at build time (about half of the icon
 * bytes, ~60 KB of the entry chunk). A file that does not have the exact
 * expected layout is left whole, so a Phosphor update can only lose the saving.
 */
const phosphorWeights = (keep: readonly string[]): Plugin => ({
  name: 'oj-phosphor-weights',
  apply: 'build',
  transform(code, id) {
    if (!/@phosphor-icons\/react\/dist\/defs\/[^/]+\.es\.js$/.test(id)) return null;
    const lines = code.split('\n');
    const open = lines.findIndex((line) => /^const [\w$]+ = \/\* @__PURE__ \*\/ new Map\(\[$/.test(line));
    const close = lines.indexOf(']);', open);
    if (open < 0 || close < 0) return null;
    const entries: string[][] = [];
    for (let i = open + 1; i < close; i += 1) {
      if (lines[i] === '  [') entries.push([]);
      if (entries.length === 0) return null;
      entries[entries.length - 1].push(lines[i]);
    }
    const weightOf = (entry: string[]) => /^ {4}"([a-z]+)",$/.exec(entry[1] ?? '')?.[1];
    const names = entries.map(weightOf);
    if (entries.length !== 6 || !keep.every((weight) => names.includes(weight))) return null;
    const kept = entries
      .filter((entry) => keep.includes(weightOf(entry) ?? ''))
      .map((entry, index, all) => {
        const body = entry.slice(0, -1);
        const end = entry[entry.length - 1].replace(/,$/, '');
        if (end !== '  ]') throw new Error(`Unexpected Phosphor icon layout in ${id}`);
        return [...body, index < all.length - 1 ? '  ],' : '  ]'];
      });
    return { code: [...lines.slice(0, open + 1), ...kept.flat(), ...lines.slice(close)].join('\n'), map: null };
  },
});

export default defineConfig(({ mode }) => {
  // Only the REACT_APP_* variables are read from the environment / .env files.
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_');
  const apiUrl = env.REACT_APP_API_URL ?? '/api';

  return {
    plugins: [react(), bootPreloads(apiUrl), phosphorWeights(PHOSPHOR_WEIGHTS)],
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
