import { defineVitestProject } from '@nuxt/test-utils/config'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '#imports': resolve(import.meta.dirname, 'test/unit/nuxt-imports.ts'),
      '#shared': resolve(import.meta.dirname, 'shared'),
    },
  },
  ssr: {
    noExternal: ['nuxt-auth-utils'],
  },
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['test/unit/*.{test,spec}.ts', 'test/integration/*.{test,spec}.ts'],
          environment: 'node',
        },
      },
      await defineVitestProject({
        test: {
          name: 'nuxt',
          include: ['test/nuxt/*.{test,spec}.ts'],
          environment: 'nuxt',
        },
      }),
    ],
  },
})
