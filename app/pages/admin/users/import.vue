<script setup lang="ts">
import { getErrorStatus } from '../../../utils/get-error-status'

definePageMeta({ layout: 'dashboard' })

useHead({ title: 'Impor siswa - Expecto Patronum' })

type StudentImportPreview = {
  rows: Array<{ line: number, name: string, email: string, error?: string }>
  summary: { total: number, valid: number, invalid: number }
}
type StudentImportResult = { created: number }

const MAX_FILE_BYTES = 256 * 1024
const messages = {
  invalidFile: 'Berkas CSV tidak valid. Pastikan kolom tepat: Nama, Email, Password.',
  previewFailed: 'Data belum dapat diperiksa. Silakan coba lagi.',
  commitFailed: 'Impor siswa gagal. Silakan coba lagi.',
  success: (count: number) => `${count} siswa berhasil ditambahkan dengan status disetujui.`,
}

const router = useRouter()
const csvText = ref('')
const fileName = ref('')
const preview = ref<StudentImportPreview | null>(null)
const isChecking = ref(false)
const isCommitting = ref(false)
const isConfirmOpen = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

const canConfirm = computed(() => Boolean(preview.value) && preview.value!.summary.valid > 0 && preview.value!.summary.invalid === 0)

function errorMessageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error) {
    const data = error.data as { message?: string } | undefined
    return data?.message ?? fallback
  }
  return fallback
}

function resetSelection() {
  csvText.value = ''
  fileName.value = ''
  preview.value = null
  errorMessage.value = ''
  if (fileInput.value) fileInput.value.value = ''
}

function redirectIfUnauthorized(error: unknown) {
  const status = getErrorStatus(error)
  if (status === 401) {
    router.replace('/login')
    return true
  }
  if (status === 403) {
    router.replace('/')
    return true
  }
  return false
}

async function checkCsv() {
  if (!csvText.value) return
  isChecking.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    preview.value = await $fetch<StudentImportPreview>('/api/admin/users/import/preview', {
      method: 'POST',
      body: { csv: csvText.value },
    })
  }
  catch (error: unknown) {
    preview.value = null
    if (!redirectIfUnauthorized(error)) {
      errorMessage.value = errorMessageFrom(error, messages.previewFailed)
    }
  }
  finally {
    isChecking.value = false
  }
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  resetSelection()
  if (!file) return
  if (file.size > MAX_FILE_BYTES) {
    errorMessage.value = 'Ukuran berkas CSV maksimal 256 KB.'
    return
  }
  fileName.value = file.name
  csvText.value = await file.text()
  await checkCsv()
}

async function confirmImport() {
  isConfirmOpen.value = false
  isCommitting.value = true
  errorMessage.value = ''
  try {
    const result = await $fetch<StudentImportResult>('/api/admin/users/import/commit', {
      method: 'POST',
      body: { csv: csvText.value },
    })
    successMessage.value = messages.success(result.created)
    resetSelection()
  }
  catch (error: unknown) {
    if (!redirectIfUnauthorized(error)) {
      const data = error && typeof error === 'object' && 'data' in error ? error.data : undefined
      if (data && typeof data === 'object' && 'rows' in data) {
        preview.value = data as StudentImportPreview
      }
      errorMessage.value = errorMessageFrom(error, messages.commitFailed)
    }
  }
  finally {
    isCommitting.value = false
  }
}
</script>

<template>
  <section class="mx-auto w-full max-w-5xl space-y-5">
    <div>
      <p class="text-sm text-indigo-200">
        Admin
      </p>
      <h1 class="text-2xl font-semibold text-white">
        Impor siswa dari CSV
      </h1>
      <p class="mt-1 text-sm text-indigo-200">
        Berkas CSV wajib memiliki kolom <strong>Nama</strong>, <strong>Email</strong>, dan <strong>Password</strong>. Akun dibuat dengan peran siswa dan status disetujui.
      </p>
    </div>

    <UAlert
      v-if="successMessage"
      color="success"
      variant="soft"
      :description="successMessage"
      role="status"
    />
    <UAlert
      v-if="errorMessage"
      color="error"
      variant="soft"
      :description="errorMessage"
      role="alert"
    />

    <AppCard>
      <UFormField
        label="Berkas CSV"
        :description="messages.invalidFile"
      >
        <input
          ref="fileInput"
          type="file"
          accept=".csv,text/csv"
          class="block w-full rounded-lg border border-white/20 bg-transparent p-3 text-sm text-indigo-100 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-400/20 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white hover:file:bg-indigo-400/30 focus:outline-none focus:ring-2 focus:ring-indigo-400"
          aria-label="Pilih berkas CSV"
          @change="onFileChange"
        >
      </UFormField>
      <div
        v-if="isChecking"
        class="mt-4 flex items-center gap-2 text-sm text-indigo-200"
        role="status"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="size-4 animate-spin"
          aria-hidden="true"
        />
        Memeriksa data...
      </div>
    </AppCard>

    <AppCard v-if="preview">
      <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-lg font-semibold text-white">
            Konfirmasi data
          </h2>
          <p class="text-sm text-indigo-200">
            {{ fileName }} — {{ preview.summary.total }} baris: {{ preview.summary.valid }} siap diimpor, {{ preview.summary.invalid }} bermasalah.
          </p>
        </div>
        <UButton
          color="primary"
          :disabled="!canConfirm || isCommitting"
          :loading="isCommitting"
          icon="i-lucide-upload"
          @click="isConfirmOpen = true"
        >
          Konfirmasi &amp; impor
        </UButton>
      </div>

      <div class="overflow-x-auto">
        <table
          class="w-full border-collapse bg-translucent text-[.9rem] text-indigo-100 max-sm:block [&_tbody]:max-sm:block [&_thead]:max-sm:hidden [&_tr]:max-sm:block [&_tr]:max-sm:border-b [&_tr:last-child]:max-sm:border-b-0 [&_td]:border-b [&_td]:border-white/8 [&_td]:p-4 [&_td:last-child]:border-b-0 [&_th]:border-b [&_th]:border-white/14 [&_th]:p-3 [&_th]:text-left [&_th]:text-[.7rem] [&_th]:font-bold [&_th]:uppercase [&_th]:tracking-[.08em] [&_th]:text-indigo-300 [&_tbody_tr:last-child_td]:border-b-0 max-sm:[&_td]:flex max-sm:[&_td]:justify-between max-sm:[&_td]:gap-4 max-sm:[&_td]:border-0 max-sm:[&_td]:p-[.35rem_0] max-sm:[&_td]:text-right max-sm:[&_td::before]:text-left max-sm:[&_td::before]:text-[.72rem] max-sm:[&_td::before]:font-bold max-sm:[&_td::before]:uppercase max-sm:[&_td::before]:tracking-wider max-sm:[&_td::before]:text-indigo-300 max-sm:[&_td::before]:content-[attr(data-label)]"
        >
          <thead>
            <tr>
              <th>Baris</th>
              <th>Nama</th>
              <th>Email</th>
              <th>Kata sandi</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in preview.rows"
              :key="row.line"
            >
              <td data-label="Baris">
                {{ row.line }}
              </td>
              <td data-label="Nama">
                <span class="font-medium text-white">{{ row.name || '—' }}</span>
              </td>
              <td
                data-label="Email"
                class="break-all text-indigo-200"
              >
                {{ row.email || '—' }}
              </td>
              <td data-label="Kata sandi">
                <span class="text-indigo-300">••••••••</span>
              </td>
              <td data-label="Status">
                <UBadge
                  :color="row.error ? 'error' : 'success'"
                  variant="subtle"
                >
                  {{ row.error ?? 'Siap diimpor' }}
                </UBadge>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <UModal
      v-model:open="isConfirmOpen"
      title="Konfirmasi impor siswa"
      :ui="{ content: 'max-w-md' }"
    >
      <template #body>
        <p class="text-sm text-gray-600 dark:text-gray-300">
          {{ preview?.summary.valid }} akun siswa akan dibuat dengan peran <strong>Siswa</strong> dan status <strong>Disetujui</strong>. Periksa kembali berkas sebelum melanjutkan; proses ini tidak dapat dibatalkan.
        </p>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :disabled="isCommitting"
          @click="isConfirmOpen = false"
        >
          Batal
        </UButton>
        <UButton
          color="primary"
          :loading="isCommitting"
          @click="confirmImport"
        >
          Ya, impor sekarang
        </UButton>
      </template>
    </UModal>
  </section>
</template>
