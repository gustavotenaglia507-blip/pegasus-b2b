import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // o compactador de CSS junta font-stretch em % no atalho `font`, que o navegador recusa inteiro
  build: { target: 'es2023', assetsInlineLimit: 0, cssMinify: false },
})
