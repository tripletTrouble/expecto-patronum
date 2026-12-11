<script setup lang="ts">
type PublicExamInfo = {
  title: string
  description: string | null
  duration: number
  questionCount: number
  access: 'ACCOUNT_ONLY' | 'GUEST_ONLY' | 'BOTH'
}

const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const { data: exam } = await useFetch<PublicExamInfo>(() => `/api/exam/${encodeURIComponent(code.value)}`)

const accessLabels = {
  ACCOUNT_ONLY: 'Khusus akun',
  GUEST_ONLY: 'Khusus tamu',
  BOTH: 'Akun atau tamu',
} as const

useHead(() => ({ title: exam.value ? `${exam.value.title} - Ujian` : 'Ujian tidak ditemukan' }))
</script>

<template>
  <main class="min-h-dvh bg-[#0d0b2b] px-5 py-8 text-white sm:px-8 sm:py-12">
    <div class="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-2xl items-center">
      <UCard
        v-if="exam"
        class="w-full border-white/10 bg-white/8 ring-1 ring-white/10"
        :ui="{ body: 'p-6 sm:p-10' }"
      >
        <p class="text-sm font-semibold uppercase tracking-[.14em] text-cyan-300">
          Informasi ujian
        </p>
        <h1 class="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          {{ exam.title }}
        </h1>
        <p
          v-if="exam.description"
          class="mt-4 whitespace-pre-wrap leading-7 text-indigo-100/75"
        >
          {{ exam.description }}
        </p>

        <dl class="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="rounded-xl bg-white/6 p-4">
            <dt class="text-sm text-indigo-100/60">
              Durasi
            </dt>
            <dd class="mt-1 font-semibold">
              {{ exam.duration }} menit
            </dd>
          </div>
          <div class="rounded-xl bg-white/6 p-4">
            <dt class="text-sm text-indigo-100/60">
              Jumlah soal
            </dt>
            <dd class="mt-1 font-semibold">
              {{ exam.questionCount }} soal
            </dd>
          </div>
          <div class="rounded-xl bg-white/6 p-4">
            <dt class="text-sm text-indigo-100/60">
              Akses
            </dt>
            <dd class="mt-1 font-semibold">
              {{ accessLabels[exam.access] }}
            </dd>
          </div>
        </dl>
      </UCard>

      <UCard
        v-else
        class="w-full border-white/10 bg-white/8 text-center ring-1 ring-white/10"
        :ui="{ body: 'p-8 sm:p-12' }"
      >
        <UIcon
          name="i-lucide-search-x"
          class="mx-auto size-12 text-cyan-300"
          aria-hidden="true"
        />
        <h1 class="mt-5 text-2xl font-semibold">
          Ujian tidak ditemukan
        </h1>
        <p class="mt-3 text-indigo-100/70">
          Kode ujian tidak valid atau ujian tersebut sudah tidak dipublikasikan.
        </p>
        <UButton
          to="/"
          class="mt-7"
          variant="outline"
          color="neutral"
        >
          Kembali ke beranda
        </UButton>
      </UCard>
    </div>
  </main>
</template>
