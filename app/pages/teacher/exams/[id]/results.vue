<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })

type Result = {
  id: string
  participantName: string
  status: 'SUBMITTED' | 'EXPIRED'
  score: number | null
  maxScore: number | null
  percentage: number | null
  predicate: 'Kurang' | 'Memadai' | 'Baik' | 'Istimewa' | null
  finishedAt: string
}

type ResultResponse = {
  exam: { id: string, title: string }
  data: Result[]
  pagination: { page: number, pageSize: number, total: number, totalPages: number }
}

const route = useRoute()
const examId = String(route.params.id)
const isDetailRoute = computed(() => Boolean(route.params.attemptId))
const page = ref(1)
const pageSize = 20
const exam = ref<ResultResponse['exam'] | null>(null)
const results = ref<Result[]>([])
const pagination = ref<ResultResponse['pagination']>({ page: 1, pageSize, total: 0, totalPages: 0 })
const isLoading = ref(true)
const errorMessage = ref('')
const dateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

function messageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error)
    return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
}

function statusLabel(status: Result['status']) {
  return status === 'EXPIRED' ? 'Waktu habis' : 'Dikirim'
}

function scoreLabel(result: Result) {
  if (result.score === null || result.maxScore === null) return 'Belum dinilai'
  const percentage = result.percentage === null ? '' : ` (${result.percentage}%)`
  return `${result.score} dari ${result.maxScore}${percentage}`
}

function formatDate(value: string) {
  return dateFormatter.format(new Date(value))
}

function rankFor(index: number) {
  return (page.value - 1) * pageSize + index + 1
}

function rankColor(rank: number) {
  if (rank === 1) return 'text-amber-500'
  if (rank === 2) return 'text-slate-400'
  return 'text-orange-600'
}

async function loadResults() {
  isLoading.value = true
  errorMessage.value = ''
  try {
    const response = await useRequestFetch()<ResultResponse>(`/api/teacher/exams/${examId}/results`, {
      query: { page: page.value, pageSize },
    })
    exam.value = response.exam
    results.value = response.data
    pagination.value = response.pagination
  }
  catch (error: unknown) {
    errorMessage.value = messageFrom(error, 'Hasil ujian belum dapat dimuat. Silakan coba lagi.')
  }
  finally {
    isLoading.value = false
  }
}

function changePage(nextPage: number) {
  page.value = nextPage
  void loadResults()
}

useHead(() => ({ title: exam.value ? `Hasil ${exam.value.title} - Expecto Patronum` : 'Hasil ujian - Expecto Patronum' }))

if (!isDetailRoute.value) await loadResults()
</script>

<template>
  <NuxtPage v-if="isDetailRoute" />
  <div
    v-else
    class="space-y-6 p-4 sm:p-6"
  >
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <NuxtLink
          :to="`/teacher/exams/${examId}`"
          class="text-sm text-primary hover:underline"
        >
          Kembali ke pengaturan ujian
        </NuxtLink>
        <h1 class="mt-2 text-2xl font-semibold text-highlighted">
          Hasil ujian
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ exam?.title ?? 'Ujian' }}
        </p>
      </div>
      <a
        :href="`/api/teacher/exams/${examId}/results/export`"
        download
        class="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-inverted transition hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-primary"
      >
        <UIcon name="i-lucide-download" />
        Ekspor CSV
      </a>
    </div>

    <UAlert
      v-if="isLoading"
      description="Memuat hasil ujian..."
      role="status"
    />

    <UAlert
      v-else-if="errorMessage"
      color="error"
      variant="subtle"
      title="Hasil ujian tidak tersedia"
      :description="errorMessage"
    >
      <template #actions>
        <UButton
          size="sm"
          color="error"
          variant="outline"
          @click="loadResults"
        >
          Coba lagi
        </UButton>
      </template>
    </UAlert>

    <UEmpty
      v-else-if="results.length === 0"
      icon="i-lucide-chart-no-axes-column"
      title="Belum ada hasil"
      description="Belum ada peserta yang menyelesaikan ujian ini."
    />

    <template v-else>
      <div class="grid gap-3">
        <UCard
          v-for="(result, index) in results"
          :key="result.id"
          class="transition hover:ring-primary/50"
        >
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="flex size-10 shrink-0 flex-col items-center justify-center rounded-full bg-elevated"
                role="img"
                :aria-label="`Peringkat ${rankFor(index)}`"
              >
                <UIcon
                  v-if="rankFor(index) <= 3"
                  name="i-lucide-medal"
                  class="size-5"
                  :class="rankColor(rankFor(index))"
                  aria-hidden="true"
                />
                <span class="text-xs font-semibold text-muted">
                  {{ rankFor(index) }}
                </span>
              </div>
              <div class="min-w-0">
                <h2 class="truncate text-base font-semibold text-highlighted">
                  {{ result.participantName }}
                </h2>
                <p class="mt-1 text-sm text-muted">
                  Selesai {{ formatDate(result.finishedAt) }}
                </p>
              </div>
            </div>
            <div class="flex items-center justify-between gap-4 sm:justify-end">
              <div class="text-left sm:text-right">
                <UBadge
                  :color="result.status === 'EXPIRED' ? 'warning' : 'success'"
                  variant="subtle"
                >
                  {{ statusLabel(result.status) }}
                </UBadge>
                <UBadge
                  v-if="result.predicate"
                  class="ml-2"
                  color="primary"
                  variant="subtle"
                >
                  {{ result.predicate }}
                </UBadge>
                <p class="mt-1 text-sm font-medium text-highlighted">
                  {{ scoreLabel(result) }}
                </p>
              </div>
              <UButton
                :to="`/teacher/exams/${examId}/results/${result.id}`"
                variant="soft"
                trailing-icon="i-lucide-arrow-right"
              >
                Lihat detail
              </UButton>
            </div>
          </div>
        </UCard>
      </div>

      <div
        v-if="pagination.totalPages > 1"
        class="flex justify-center"
      >
        <UPagination
          :page="page"
          :total="pagination.total"
          :items-per-page="pageSize"
          @update:page="changePage"
        />
      </div>
    </template>
  </div>
</template>
