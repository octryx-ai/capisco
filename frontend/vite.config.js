import { defineConfig, loadEnv, transformWithEsbuild } from 'vite';
import react from '@vitejs/plugin-react';

// Many .js files contain JSX. This plugin runs exactly those files through the
// esbuild JSX loader; .ts/.tsx files are handled as usual.
const jsxInJsFiles = {
  name: 'treat-js-files-as-jsx',
  async transform(code, id) {
    if (!/src\/.*\.js$/.test(id)) return null;
    return transformWithEsbuild(code, id, { loader: 'jsx', jsx: 'automatic' });
  }
};

// Build only: the first element of <head> is a <base href> with the
// placeholder the server replaces (see base above). Not in dev - there the
// app is served at "/" and a placeholder base would break every URL.
const baseHrefPlaceholder = {
  name: 'base-href-placeholder',
  apply: 'build',
  transformIndexHtml(html) {
    return html.replace('<head>', '<head>\n    <base href="/__APP_BASE__/" />');
  }
};

// The REACT_APP_* variable names are kept and mapped onto process.env.* via
// define, so the code can keep reading process.env.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_');
  return {
    plugins: [jsxInJsFiles, react(), baseHrefPlaceholder],
    // Production assets are referenced RELATIVELY and resolved against a
    // <base href> that the server fills in when it delivers index.html
    // (APP_BASE_PATH: "/" standalone, "/<prefix>/" behind a sign-in or reverse proxy). So only
    // index.html carries the path - JS and CSS are served exactly as built.
    base: mode === 'production' ? './' : '/',
    // Unit tests (Vitest, jsdom).
    test: {
      environment: 'jsdom',
      // Date expectations in tests assume one fixed zone, whatever the machine runs in.
      env: { TZ: 'Europe/Paris' },
      globals: true,
      setupFiles: ['./src/test-setup.js'],
      include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'],
      exclude: ['node_modules/**', 'e2e/**', 'tests/**']
    },
    optimizeDeps: {
      esbuildOptions: {
        loader: { '.js': 'jsx' }
      }
    },
    define: {
      // A production build without a configured address calls the backend on its own origin (nginx forwards /api in a
      // container). The dev server keeps the http://localhost:8081 fallback.
      'process.env.REACT_APP_BACKEND_URL': env.REACT_APP_BACKEND_URL
        ? JSON.stringify(env.REACT_APP_BACKEND_URL)
        : (mode === 'production' ? 'window.__APP_BACKEND_URL__' : JSON.stringify('')),
      'process.env.REACT_APP_API_URL': (env.REACT_APP_API_URL || env.REACT_APP_BACKEND_URL)
        ? JSON.stringify(env.REACT_APP_API_URL || env.REACT_APP_BACKEND_URL)
        : (mode === 'production' ? 'window.__APP_BACKEND_URL__' : JSON.stringify('')),
      'process.env.REACT_APP_ENABLE_LOGS': JSON.stringify(env.REACT_APP_ENABLE_LOGS ?? ''),
      'process.env.REACT_APP_DEBUG_MODE': JSON.stringify(env.REACT_APP_DEBUG_MODE ?? ''),
      // Row limits of grid tiles. Empty means "default" - the values belong in
      // the environment, not in the code.
      'process.env.REACT_APP_TABLE_ROW_LIMIT': JSON.stringify(env.REACT_APP_TABLE_ROW_LIMIT ?? ''),
      'process.env.REACT_APP_TABLE_ROW_LIMIT_FACTOR': JSON.stringify(env.REACT_APP_TABLE_ROW_LIMIT_FACTOR ?? ''),
      'process.env.REACT_APP_TABLE_ROW_LIMIT_MAX': JSON.stringify(env.REACT_APP_TABLE_ROW_LIMIT_MAX ?? ''),
      // Time budget of the total-count query (see utils/serverMode.ts). Beyond it
      // the tile omits the count instead of making the view wait.
      'process.env.REACT_APP_TABLE_COUNT_BUDGET_MS': JSON.stringify(env.REACT_APP_TABLE_COUNT_BUDGET_MS ?? '')
    },
    server: {
      port: 3000
    },
    build: {
      outDir: 'build',
      chunkSizeWarningLimit: 4000,
      rollupOptions: {
        output: {
          // Bundle heavy vendor packages separately: smaller main chunk,
          // better browser caching and a lower build memory peak
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('react-icons')) return 'vendor-icons';
            if (id.includes('ag-grid')) return 'vendor-aggrid';
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('mathjs')) return 'vendor-mathjs';
            if (id.includes('ace-builds') || id.includes('react-ace')) return 'vendor-ace';
            if (id.includes('reactflow')) return 'vendor-reactflow';
            if (id.includes('cytoscape')) return 'vendor-cytoscape';
            return undefined;
          }
        }
      }
    }
  };
});
