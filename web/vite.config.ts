import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Only approved live assets. Historical datasets and paper PDFs stay out of Pages.
  publicDir: 'site',
  base: process.env.GITHUB_ACTIONS ? '/seebot/' : '/',
})
