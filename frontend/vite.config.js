import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/**
 * A short id for THIS build, e.g. "591243f · Nov 17 14:05".
 * Render sets RENDER_GIT_COMMIT during builds; locally we ask git; otherwise just the time.
 */
function buildId() {
  let commit = process.env.RENDER_GIT_COMMIT || ''
  if (!commit) {
    try {
      commit = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
    } catch {
      commit = 'local'
    }
  }
  const when = new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  return `${commit.slice(0, 7)} · ${when}`
}
const BUILD_ID = buildId()

/** Writes the build id into dist/sw.js, so every deploy gets a NEW cache name (old caches are deleted). */
function stampServiceWorker() {
  return {
    name: 'cleartrack-stamp-sw',
    apply: 'build',
    closeBundle() {
      const file = path.resolve(import.meta.dirname, 'dist/sw.js')
      if (!fs.existsSync(file)) return
      const id = BUILD_ID.replace(/[^\w-]/g, '_')
      fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('__BUILD_ID__', id))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), stampServiceWorker()],
  define: {
    // shown in tiny text at the bottom of Welcome and Login, so you can see which version is live
    __APP_VERSION__: JSON.stringify(BUILD_ID),
  },
  resolve: {
    // Lets us write `import X from '@/components/X'` instead of '../../components/X'
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
})
