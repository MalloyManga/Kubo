import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

const rootDir = dirname(fileURLToPath(import.meta.url))

function kuboApiPlugin(): Plugin {
  const middlewareUrl = new URL('./dev/vite-api-middleware.mjs', import.meta.url).href
  const loadMiddleware = () =>
    import(/* @vite-ignore */ middlewareUrl).then((mod) => mod.createViteApiMiddleware())

  return {
    name: 'kubo-local-api',
    async configureServer(server) {
      const middleware = await loadMiddleware()
      server.middlewares.use('/functions/v1/app', middleware)
    },
    async configurePreviewServer(server) {
      const middleware = await loadMiddleware()
      server.middlewares.use('/functions/v1/app', middleware)
    }
  }
}

function kuboPromoRoutePlugin(): Plugin {
  const rewritePromoUrl = (req: { url?: string }) => {
    if (!req.url) return
    const [pathname, query] = req.url.split('?')
    if (pathname === '/promo' || pathname === '/promo/') {
      req.url = query ? `/promo.html?${query}` : '/promo.html'
    }
  }

  return {
    name: 'kubo-promo-route',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewritePromoUrl(req)
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewritePromoUrl(req)
        next()
      })
    }
  }
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), kuboApiPlugin(), kuboPromoRoutePlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(rootDir, 'index.html'),
        promo: resolve(rootDir, 'promo.html')
      }
    }
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: true
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: true
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts']
  }
})
