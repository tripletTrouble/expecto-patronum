import { z } from 'zod'

export const examSettingsSchema = z.object({
  title: z.string().trim().min(1, 'Judul ujian wajib diisi').max(200, 'Judul ujian terlalu panjang'),
  description: z.string().trim().max(2000, 'Deskripsi ujian terlalu panjang').nullable().optional(),
  durationMin: z.number().int().min(1, 'Durasi ujian minimal 1 menit').max(480, 'Durasi ujian maksimal 480 menit'),
  access: z.enum(['ACCOUNT_ONLY', 'GUEST_ONLY', 'BOTH']),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
}).strict()

export type ExamSettings = z.infer<typeof examSettingsSchema>
