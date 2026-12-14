import { defineConfig, type Plugin } from 'vite';

/**
 * Production CSP: no network at all (connect-src 'none'), no inline script, no plugins/frames/forms.
 * Fonts are bundled, so nothing third-party loads. Injected at build time because the dev server
 * needs a websocket and inline HMR code.
 */
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self' data:",
  "img-src 'self' blob: data:", "media-src blob:", "worker-src 'self' blob:", "connect-src 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');

const csp = (): Plugin => ({
  name: 'codex-csp', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
});

// Relative base so the build works on GitHub Pages under any repo name.
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  // Vite's modulepreload polyfill calls fetch(), which connect-src 'none' blocks.
  // Every browser that supports module workers already supports modulepreload natively.
  build: { modulePreload: { polyfill: false } },
  plugins: [csp()],
});
