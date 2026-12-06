import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages 子路径站点：https://jimthink.github.io/Life-RPG/
  base: '/Life-RPG/',
  plugins: [react(), tailwindcss()],
})
