<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })

useHead({ title: 'Dashboard siswa - Expecto Patronum' })

type Summary = {
  totalAttempts: number
  highestPercentage: number | null
  lowestPercentage: number | null
  averagePercentage: number | null
}

type DashboardResponse = {
  summary: Summary
}

const { data, error, refresh } = await useFetch<DashboardResponse>('/api/student/dashboard')

const cards = computed(() => [
  { label: 'Ujian diikuti', value: data.value?.summary.totalAttempts ?? 0, icon: 'i-lucide-clipboard-check', suffix: '' },
  { label: 'Nilai tertinggi', value: data.value?.summary.highestPercentage, icon: 'i-lucide-trophy', suffix: '%' },
  { label: 'Nilai terendah', value: data.value?.summary.lowestPercentage, icon: 'i-lucide-trending-down', suffix: '%' },
  { label: 'Rata-rata nilai', value: data.value?.summary.averagePercentage, icon: 'i-lucide-chart-no-axes-combined', suffix: '%' },
])

function displayScore(value: number | null | undefined) {
  return value == null ? '—' : `${value}`
}

function retry() {
  void refresh()
}
</script>

<template>
  <div class="space-y-6 p-4 sm:p-6">
    <div>
      <h1 class="text-2xl font-semibold text-highlighted">
        Dashboard siswa
      </h1>
      <p class="mt-1 text-sm text-muted">
        Lihat ringkasan hasil ujian dan lanjutkan ujian yang masih berjalan.
      </p>
    </div>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      title="Dashboard belum dapat dimuat"
      description="Periksa koneksi lalu coba lagi."
    >
      <template #actions>
        <UButton
          size="sm"
          color="error"
          variant="outline"
          @click="retry"
        >
          Coba lagi
        </UButton>
      </template>
    </UAlert>

    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <UCard
        v-for="card in cards"
        :key="card.label"
      >
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="text-sm text-muted">
              {{ card.label }}
            </p>
            <p class="mt-2 text-3xl font-semibold tabular-nums text-highlighted">
              {{ displayScore(card.value) }}<span
                v-if="card.value != null && card.suffix"
                class="text-lg text-muted"
              >{{ card.suffix }}</span>
            </p>
          </div>
          <span class="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <UIcon
              :name="card.icon"
              class="size-5"
              aria-hidden="true"
            />
          </span>
        </div>
      </UCard>
    </div>

    <UCard>
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">
            Siap mengikuti ujian?
          </h2>
          <p class="mt-1 text-sm text-muted">
            Masukkan kode ujian untuk memulai atau melanjutkan.
          </p>
        </div>
        <UButton
          to="/student/exams"
          icon="i-lucide-arrow-right"
          trailing
        >
          Menu ujian
        </UButton>
      </div>
    </UCard>
  </div>
</template>
