import { z } from 'zod'

export const guestAttemptBodySchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(100, 'Nama terlalu panjang'),
  identifier: z.string().trim().max(100, 'Identitas terlalu panjang').optional(),
}).strict()

export type GuestAttemptBody = z.infer<typeof guestAttemptBodySchema>
