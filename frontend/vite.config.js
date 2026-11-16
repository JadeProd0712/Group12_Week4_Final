import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Lets us write `import X from '@/components/X'` instead of '../../components/X'
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
})
