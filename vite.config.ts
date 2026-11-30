import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// GitHub Pages serves the app under /<repo>/. Override with VITE_BASE if the repo name differs.
const base = process.env['VITE_BASE'] ?? '/pdf-insight/'

export default defineConfig({
  base,
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
  },
})
