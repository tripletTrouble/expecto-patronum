import { resolve } from 'node:path'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxt/eslint', 'nuxt-auth-utils', '@nuxt/fonts'],
  devtools: { enabled: true },
  app: {
    head: {
      htmlAttrs: {
        lang: 'id',
      },
      link: [
        {
          rel: 'icon',
          type: 'image/webp',
          href: '/logo.webp',
          sizes: '512x512',
        },
      ],
    },
  },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    storageDriver: process.env.STORAGE_DRIVER ?? 'local',
    mediaDirectory: process.env.MEDIA_DIRECTORY ?? '.data/media',
    supabaseUrl: process.env.SUPABASE_URL ?? '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    supabaseBucket: process.env.SUPABASE_STORAGE_BUCKET ?? 'media',
    public: {
      adminEmail: process.env.ADMIN_EMAIL,
      appBaseUrl: process.env.NUXT_PUBLIC_APP_BASE_URL ?? '',
      mediaPublicUrlPrefix: process.env.MEDIA_PUBLIC_URL_PREFIX
        ?? (process.env.STORAGE_DRIVER === 'supabase' && process.env.SUPABASE_URL
          ? `${process.env.SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(process.env.SUPABASE_STORAGE_BUCKET ?? 'media')}/`
          : '/api/media/'),
    },
  },
  alias: {
    '#shared': resolve(import.meta.dirname, 'shared'),
  },
  compatibilityDate: '2025-07-15',
  nitro: {
    experimental: {
      tasks: true,
    },
  },
  typescript: {
    strict: true,
  },
  eslint: {
    config: {
      stylistic: true,
    },
  },
})
