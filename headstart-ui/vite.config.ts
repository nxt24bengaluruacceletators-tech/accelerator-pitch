import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Served via a dedicated nginx block for this port that forwards the full
// path unchanged (no prefix stripping) — see /etc/nginx/conf.d/code-editor.conf.
// base must match the browser-visible subpath so Vite's own absolute asset
// URLs (e.g. "/@vite/client") resolve correctly: the browser treats a
// leading "/" as domain-root-relative, not proxy-prefix-relative.
export default defineConfig({
  base: '/app/8511/',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 8511,
    strictPort: true,
    allowedHosts: true,
  },
})
