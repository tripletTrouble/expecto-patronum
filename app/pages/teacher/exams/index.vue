<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Ujian - Expecto Patronum' })

type Exam = {
  id: string
  title: string
  status: 'DRAFT' | 'PUBLISHED'
  questionCount: number
  durationMin: number
  updatedAt: string
}

type ExamResponse = {
  data: Exam[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

const page = ref(1)
const pageSize = 20
const exams = ref<Exam[]>([])
const pagination = ref<ExamResponse['pagination']>({ page: 1, pageSize, total: 0, totalPages: 0 })
const isLoading = ref(true)
const errorMessage = ref('')
const actionError = ref('')
const deletingExam = ref<Exam | null>(null)
const isDeleteModalOpen = ref(false)
const deletingId = ref('')
const dateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

function messageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error)
    return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
}

function formatUpdatedAt(value: string) {
  return dateFormatter.format(new Date(value))
}

function statusLabel(status: Exam['status']) {
  return status === 'DRAFT' ? 'Draf' : 'Terpublikasi'
}

async function loadExams() {
  isLoading.value = true
  errorMessage.value = ''
  try {
    const result = await useRequestFetch()<ExamResponse>('/api/teacher/exams', {
      query: { page: page.value, pageSize },
    })
    exams.value = result.data
    pagination.value = result.pagination
  }
  catch (error: unknown) {
    errorMessage.value = messageFrom(error, 'Daftar ujian belum dapat dimuat. Silakan coba lagi.')
  }
  finally {
    isLoading.value = false
  }
}

function changePage(nextPage: number) {
  page.value = nextPage
  void loadExams()
}

function requestDelete(exam: Exam) {
  deletingExam.value = exam
  isDeleteModalOpen.value = true
}

function cancelDelete() {
  isDeleteModalOpen.value = false
  deletingExam.value = null
}

async function confirmDelete() {
  const exam = deletingExam.value
  if (!exam) return
  cancelDelete()
  deletingId.value = exam.id
  actionError.value = ''
  try {
    await $fetch(`/api/teacher/exams/${exam.id}`, { method: 'DELETE' })
    if (exams.value.length === 1 && page.value > 1) page.value--
    await loadExams()
  }
  catch (error: unknown) {
    actionError.value = messageFrom(error, 'Ujian belum dapat dihapus. Silakan coba lagi.')
  }
  finally {
    deletingId.value = ''
  }
}

await loadExams()
</script>

<template>
  <div class="space-y-6 p-4 sm:p-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold text-highlighted">
          Ujian
        </h1>
        <p class="mt-1 text-sm text-muted">
          Kelola ujian yang Anda buat.
        </p>
      </div>
      <UButton
        to="/teacher/exams/new"
        icon="i-lucide-plus"
        class="w-full justify-center sm:w-auto"
      >
        Buat ujian
      </UButton>
    </div>

    <UAlert
      v-if="actionError"
      color="error"
      variant="subtle"
      :description="actionError"
    />

    <div
      v-if="isLoading"
      class="grid gap-3"
    >
      <USkeleton
        v-for="item in 4"
        :key="item"
        class="h-32 w-full rounded-xl"
      />
    </div>

    <UAlert
      v-else-if="errorMessage"
      color="error"
      variant="subtle"
      title="Daftar ujian tidak tersedia"
      :description="errorMessage"
    >
      <template #actions>
        <UButton
          size="sm"
          color="error"
          variant="outline"
          @click="loadExams"
        >
          Coba lagi
        </UButton>
      </template>
    </UAlert>

    <UEmpty
      v-else-if="exams.length === 0"
      icon="i-lucide-clipboard-list"
      title="Belum ada ujian"
      description="Buat ujian pertama Anda untuk mulai menyusun evaluasi siswa."
    >
      <template #actions>
        <UButton
          to="/teacher/exams/new"
          icon="i-lucide-plus"
        >
          Buat ujian
        </UButton>
      </template>
    </UEmpty>

    <template v-else>
      <div class="grid gap-3">
        <UCard
          v-for="exam in exams"
          :key="exam.id"
          class="transition hover:ring-primary/50"
        >
          <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <NuxtLink
              :to="`/teacher/exams/${exam.id}`"
              class="min-w-0 flex-1 rounded focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="truncate text-base font-semibold text-highlighted">{{ exam.title }}</h2>
                <UBadge
                  :color="exam.status === 'DRAFT' ? 'warning' : 'success'"
                  variant="subtle"
                >
                  {{ statusLabel(exam.status) }}
                </UBadge>
              </div>
              <dl class="mt-3 grid grid-cols-2 gap-x-5 gap-y-2 text-sm text-muted sm:flex sm:flex-wrap">
                <div><dt class="sr-only">Jumlah soal</dt><dd>{{ exam.questionCount }} soal</dd></div>
                <div><dt class="sr-only">Durasi</dt><dd>{{ exam.durationMin }} menit</dd></div>
                <div class="col-span-2"><dt class="sr-only">Diperbarui</dt><dd>Diperbarui {{ formatUpdatedAt(exam.updatedAt) }}</dd></div>
              </dl>
            </NuxtLink>
            <div class="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
              <UButton
                :to="`/teacher/exams/${exam.id}/results`"
                color="primary"
                variant="soft"
                icon="i-lucide-chart-no-axes-column"
              >
                Lihat hasil
              </UButton>
              <UButton
                v-if="exam.status === 'DRAFT'"
                color="error"
                variant="ghost"
                icon="i-lucide-trash-2"
                :loading="deletingId === exam.id"
                :aria-label="`Hapus ujian ${exam.title}`"
                @click="requestDelete(exam)"
              />
              <span
                v-else
                class="text-xs text-muted sm:max-w-32 sm:text-right"
              >Ujian terpublikasi tidak dapat dihapus</span>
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

    <UModal
      v-model:open="isDeleteModalOpen"
      title="Hapus ujian?"
    >
      <template #body>
        <p class="text-sm text-muted">
          Ujian “{{ deletingExam?.title }}” beserta semua percobaan dan hasil siswa akan dihapus. Tindakan ini tidak dapat dibatalkan.
        </p>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          @click="cancelDelete"
        >
          Batal
        </UButton>
        <UButton
          color="error"
          @click="confirmDelete"
        >
          Hapus ujian
        </UButton>
      </template>
    </UModal>
  </div>
</template>
