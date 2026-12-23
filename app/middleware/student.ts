import { safeRedirect } from '../utils/safe-redirect'

type StudentAuthError = {
  statusCode?: number
}

type StudentUser = {
  role: 'ADMIN' | 'TEACHER' | 'STUDENT'
}

export default defineNuxtRouteMiddleware(async (to) => {
  try {
    const user = await useRequestFetch()<StudentUser>('/api/auth/me')

    if (user.role !== 'STUDENT') {
      return navigateTo({ path: '/', query: { error: 'forbidden' } })
    }
  }
  catch (error: unknown) {
    const statusCode = error && typeof error === 'object' && 'statusCode' in error
      ? (error as StudentAuthError).statusCode
      : undefined

    if (statusCode === 401) {
      return navigateTo({
        path: '/login',
        query: { redirect: safeRedirect(to.fullPath) },
      })
    }

    if (statusCode === 403) {
      return navigateTo({ path: '/', query: { error: 'forbidden' } })
    }

    throw error
  }
})
