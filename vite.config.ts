import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { previewHeadersPlugin } from './build/headers.ts'
import { offlinePlugin } from './build/offline-plugin.ts'

// The commit being built: Cloudflare's build sets WORKERS_CI_COMMIT_SHA;
// locally, ask git.
function appVersion(): string {
  const sha = process.env.WORKERS_CI_COMMIT_SHA
  if (sha) return sha.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'dev'
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offlinePlugin(), previewHeadersPlugin(new URL('./public/_headers', import.meta.url))],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
  // Build workers as ES modules so they can import shared code and load
  // large dependencies (such as the Ghostscript WASM) on demand.
  worker: {
    format: 'es',
  },
})
