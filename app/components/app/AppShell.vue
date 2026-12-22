<script setup lang="ts">
import type { DropdownMenuItem, NavigationMenuItem } from '@nuxt/ui'

const { clear } = useUserSession()
const route = useRoute()
const { data: currentUser } = await useFetch<{
  name: string
  email: string
  role: 'ADMIN' | 'TEACHER' | 'STUDENT'
}>('/api/auth/me')

const navigationItems: Array<
  NavigationMenuItem & { roles?: Array<'ADMIN' | 'TEACHER' | 'STUDENT'> }
> = [
  {
    label: 'Dashboard',
    icon: 'i-lucide-layout-dashboard',
    to: '/admin',
    roles: ['ADMIN'],
  },
  {
    label: 'Dashboard',
    icon: 'i-lucide-layout-dashboard',
    to: '/teacher',
    roles: ['TEACHER'],
  },
  {
    label: 'Dashboard',
    icon: 'i-lucide-layout-dashboard',
    to: '/student',
    roles: ['STUDENT'],
  },
  {
    label: 'Ujian',
    icon: 'i-lucide-clipboard-list',
    to: '/student/exams',
    roles: ['STUDENT'],
  },
  {
    label: 'Persetujuan guru',
    icon: 'i-lucide-user-check',
    to: '/admin/teachers',
    roles: ['ADMIN'],
  },
  {
    label: 'Impor siswa',
    icon: 'i-lucide-file-up',
    to: '/admin/users/import',
    roles: ['ADMIN'],
  },
  {
    label: 'Workspace',
    icon: 'i-lucide-file-question',
    to: '/teacher/questions',
    roles: ['TEACHER'],
  },
  {
    label: 'Ujian',
    icon: 'i-lucide-clipboard-list',
    to: '/teacher/exams',
    roles: ['TEACHER'],
  },
]

function isNavigationItemActive(to: string) {
  const exactOnlyRoutes = ['/', '/admin', '/teacher', '/student']
  return (
    route.path === to
    || (!exactOnlyRoutes.includes(to) && route.path.startsWith(`${to}/`))
  )
}

const navigation = computed<NavigationMenuItem[][]>(() => [
  [
    ...navigationItems
      .filter(
        item =>
          !item.roles
          || item.roles.includes(currentUser.value?.role ?? 'STUDENT'),
      )
      .map(item => ({
        ...item,
        active:
          typeof item.to === 'string' && isNavigationItemActive(item.to),
        class:
          typeof item.to === 'string' && isNavigationItemActive(item.to)
            ? 'text-primary before:bg-primary/10'
            : undefined,
      })),
  ],
])

const pageTitles: Record<string, string> = {
  '/': 'Beranda',
  '/admin': 'Dashboard admin',
  '/teacher': 'Dashboard guru',
  '/student': 'Dashboard siswa',
  '/student/exams': 'Ujian siswa',
  '/admin/teachers': 'Persetujuan guru',
  '/admin/users/import': 'Impor siswa',
  '/teacher/questions': 'Workspace',
  '/teacher/questions/new': 'Buat soal',
  '/teacher/exams': 'Ujian',
}

const pageTitle = computed(() => pageTitles[route.path] ?? 'Dashboard')
const userInitials = computed(
  () =>
    currentUser.value?.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(name => name.charAt(0).toUpperCase())
      .join('') || '?',
)

const userMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: currentUser.value?.name ?? 'Pengguna',
      description: currentUser.value?.email ?? '',
      type: 'label',
    },
  ],
  [
    {
      label: 'Pengaturan profil (segera hadir)',
      icon: 'i-lucide-user-cog',
      disabled: true,
    },
  ],
  [
    {
      label: 'Keluar',
      icon: 'i-lucide-log-out',
      color: 'error',
      onSelect: logout,
    },
  ],
])

useHead({
  bodyAttrs: {
    class: 'dashboard-page',
  },
})

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/login')
}
</script>

<template>
  <UDashboardGroup>
    <UDashboardSidebar
      collapsible
      :ui="{
        root: 'h-full min-h-0 border-r border-[var(--app-shell-border)]',
        header: 'border-b border-[var(--app-shell-border)]',
      }"
    >
      <template #header="{ collapsed }">
        <NuxtLink
          to="/"
          class="flex min-w-0 items-center gap-3"
          aria-label="Expecto Patronum, beranda"
        >
          <img
            src="/logo.webp"
            alt=""
            width="24"
            height="24"
            class="size-6 shrink-0"
            aria-hidden="true"
          >
          <span
            v-if="!collapsed"
            class="min-w-0"
          >
            <span class="block truncate font-bold text-primary text-sm">
              Expecto Patronum
            </span>
          </span>
        </NuxtLink>
      </template>

      <template #default="{ collapsed }">
        <UNavigationMenu
          :items="navigation[0]"
          :collapsed="collapsed"
          orientation="vertical"
          highlight
          class="mt-4"
        />
      </template>

      <template #footer="{ collapsed }">
        <div class="w-full">
          <UDropdownMenu
            :items="userMenuItems"
            :content="{ side: 'top', align: 'start', sideOffset: 8 }"
            :ui="{
              content:
                'w-72 border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] shadow-xl shadow-black/20',
              viewport: 'divide-y divide-[var(--app-shell-border)]',
              separator: 'bg-[var(--app-shell-border)]',
            }"
          >
            <UButton
              color="neutral"
              variant="ghost"
              :square="collapsed"
              :block="!collapsed"
              class="w-full justify-start bg-[var(--app-shell-bg)] text-[var(--app-shell-text)] hover:bg-[var(--app-shell-border)]"
              :aria-label="`Menu pengguna ${currentUser?.name ?? ''}`"
            >
              <span
                class="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--app-shell-accent)] font-semibold text-white"
                aria-hidden="true"
              >
                {{ userInitials }}
              </span>
              <span
                v-if="!collapsed"
                class="min-w-0 flex-1 text-left"
              >
                <span class="block truncate font-medium">{{
                  currentUser?.name ?? "Memuat pengguna..."
                }}</span>
                <span
                  class="block truncate text-xs text-[var(--app-shell-muted)]"
                >{{ currentUser?.email ?? "" }}</span>
              </span>
              <UIcon
                v-if="!collapsed"
                name="i-lucide-chevrons-up-down"
                class="size-4 shrink-0 text-[var(--app-shell-muted)]"
                aria-hidden="true"
              />
            </UButton>
          </UDropdownMenu>
        </div>
      </template>
    </UDashboardSidebar>

    <UDashboardPanel
      class="min-h-0"
      :ui="{
        body: 'min-h-0 overflow-y-auto',
      }"
    >
      <template #header>
        <UDashboardNavbar
          :title="pageTitle"
          :ui="{
            root: 'border-b border-[var(--app-shell-border)]',
          }"
        >
          <template #leading>
            <UDashboardSidebarCollapse />
          </template>
        </UDashboardNavbar>
      </template>

      <template #body>
        <slot />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
