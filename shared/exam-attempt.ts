import { z } from 'zod'

export const guestAttemptBodySchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(100, 'Nama terlalu panjang'),
  className: z.string().trim().max(50, 'Kelas terlalu panjang').optional(),
  number: z.string().trim().max(50, 'Nomor terlalu panjang').optional(),
}).strict().refine(
  value => Boolean(value.className) === Boolean(value.number),
  { message: 'Kelas dan nomor harus diisi bersama', path: ['className'] },
)

export type GuestAttemptBody = z.infer<typeof guestAttemptBodySchema>

export function buildGuestIdentifier(input: GuestAttemptBody) {
  if (!input.className || !input.number) return undefined
  return `${input.className}-${input.number}`
}
