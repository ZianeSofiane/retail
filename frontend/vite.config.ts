import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), react()],
  server: {
    proxy: {
      '/api/v1/products': process.env.VITE_CATALOG_TARGET || 'http://localhost:8081',
      '/api/v1/orders': process.env.VITE_ORDER_TARGET || 'http://localhost:8083',
      '/api/v1/payments': process.env.VITE_PAYMENT_TARGET || 'http://localhost:8084',
    },
  },
  preview: {
    proxy: {
      '/api/v1/products': process.env.VITE_CATALOG_TARGET || 'http://localhost:8081',
      '/api/v1/orders': process.env.VITE_ORDER_TARGET || 'http://localhost:8083',
      '/api/v1/payments': process.env.VITE_PAYMENT_TARGET || 'http://localhost:8084',
    },
  },
})
