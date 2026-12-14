import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import { minimal2023Preset } from '@vite-pwa/assets-generator/config'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // En développement, /api est relayé vers le back : pas de CORS à régler.
  const back = env.VITE_API_PROXY || 'http://127.0.0.1:8001'

  return {
    define: {
      __VERSION_APPLICATION__: JSON.stringify(process.env.npm_package_version ?? 'dev'),
    },
    plugins: [
      // Avant react() : il génère src/routeTree.gen.ts à partir de src/routes/.
      tanstackRouter({ target: 'react', autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      VitePWA({
        // L'utilisateur choisit quand recharger : un formulaire en cours n'est pas perdu.
        registerType: 'prompt',
        pwaAssets: {
          // La mascotte sur fond crème, carrée et avec marge : lisible même en 64 px.
          image: 'public/icone-app.png',
          // L'image a déjà sa marge et son fond crème : pas de cadre blanc ajouté autour.
          preset: {
            ...minimal2023Preset,
            maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: '#fef7e4' } },
            apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#fef7e4' } },
          },
          overrideManifestIcons: true,
        },
        manifest: {
          name: "BARA'CHAP",
          short_name: "BARA'CHAP",
          description: 'Réparations et petits travaux pour les entreprises, partout en Côte d’Ivoire',
          id: '/',
          lang: 'fr',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          theme_color: '#d7191c',
          background_color: '#f8f6f3',
          categories: ['business', 'productivity', 'utilities'],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webp,woff2,webmanifest}'],
          navigateFallback: '/index.html',
          // Les réponses de l'API ne passent jamais par le cache du service worker :
          // elles sont propres à chaque compte. TanStack Query garde ce qu'il faut.
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
        },
        devOptions: { enabled: false },
      }),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      proxy: { '/api': { target: back } },
    },
    preview: {
      port: 4173,
      proxy: { '/api': { target: back } },
    },
    build: {
      target: 'es2022',
      sourcemap: true,
    },
  }
})
