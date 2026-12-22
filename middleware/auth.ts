// ============================================================================
// FILE: /middleware/auth.ts - STABLE PROTECTED-ROUTE GUARD
// ============================================================================
import { defineNuxtRouteMiddleware, navigateTo } from '#app'
import { useSupabaseClient, useSupabaseUser } from '#imports'
import { hasStoredSession } from '~/utils/stored-session'
import { useMfa } from '~/composables/use-mfa'

export default defineNuxtRouteMiddleware(async (to) => {
  if (!to?.path) return

  const user = useSupabaseUser()
  const normalizedPath = to.path.replace(/\/$/, '') || '/'

  const publicRoutes = [
    '/', '/signin', '/signup', '/auth/forgot-password', 
    '/auth/reset-password', '/auth/verify-email', 
    '/terms-and-policy', '/privacy-policy', '/privacy', '/terms'
  ]
  const protectedPrefixes = [
    '/feed', '/profile', '/settings', '/notifications', 
    '/messages', '/chat', '/explore', '/match', '/wallet', '/admin'
  ]

  const startsWithSegment = (path: string, prefix: string) => 
    path === prefix || path.startsWith(`${prefix}/`)
  
  const isPublicRoute = publicRoutes.some((route) => startsWithSegment(normalizedPath, route))
  const isProtectedRoute = protectedPrefixes.some((route) => startsWithSegment(normalizedPath, route))

  if (!isProtectedRoute || isPublicRoute) return

  // Native session validation via @nuxtjs/supabase
  if (!user.value) {
    // Native shells restore the session asynchronously, and an offline refresh keeps it stored.
    if (import.meta.client) {
      const { data } = await useSupabaseClient().auth.getSession().catch(() => ({ data: { session: null } }))
      if (data.session || hasStoredSession()) return
    }
    return navigateTo(`/signin?redirect=${encodeURIComponent(to.fullPath)}`, { replace: true })
  }
  if (await useMfa().isPending().catch(() => false)) {
    return navigateTo(`/signin?redirect=${encodeURIComponent(to.fullPath)}`, { replace: true })
  }
})
