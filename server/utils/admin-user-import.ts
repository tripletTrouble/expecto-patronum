import { Prisma } from '../../prisma/generated/prisma/client'
import { z } from 'zod'

import { prisma } from './prisma'
import { registrationSchema } from './register'

export const MAX_IMPORT_CSV_BYTES = 256 * 1024
export const MAX_IMPORT_ROWS = 200

export const studentImportBodySchema = z.object({
  csv: z.string().min(1, 'Berkas CSV wajib diisi').max(MAX_IMPORT_CSV_BYTES, 'Berkas CSV terlalu besar'),
}).strict()

export type StudentImportBody = z.infer<typeof studentImportBodySchema>

export type StudentImportPreviewRow = {
  line: number
  name: string
  email: string
  error?: string
}

export type StudentImportPreview = {
  rows: StudentImportPreviewRow[]
  summary: { total: number, valid: number, invalid: number }
}

export type ImportedStudent = {
  name: string
  email: string
  role: 'STUDENT'
  status: 'APPROVED'
}

export type StudentImportResult = {
  created: number
  students: ImportedStudent[]
}

type RawCsvRecord = { line: number, fields: string[] }
type ParsedStudentRow = { line: number, columnCount: number, name: string, email: string, password: string }

export class StudentImportCsvError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StudentImportCsvError'
  }
}

export class StudentImportInvalidDataError extends Error {
  constructor(public readonly preview: StudentImportPreview) {
    super('Data CSV tidak valid')
    this.name = 'StudentImportInvalidDataError'
  }
}

export class StudentImportDuplicateEmailError extends Error {
  constructor(public readonly emails: string[]) {
    super('Ada email yang sudah terdaftar')
    this.name = 'StudentImportDuplicateEmailError'
  }
}

function parseCsvRecords(csv: string): RawCsvRecord[] {
  if (Buffer.byteLength(csv, 'utf8') > MAX_IMPORT_CSV_BYTES) {
    throw new StudentImportCsvError('Ukuran berkas CSV maksimal 256 KB')
  }

  const text = csv.replace(/^\uFEFF/, '')
  const records: RawCsvRecord[] = []
  let fields: string[] = []
  let field = ''
  let quoted = false
  let quoteClosed = false
  let line = 1
  let recordLine = 1

  const endField = () => {
    fields.push(field)
    field = ''
    quoteClosed = false
  }
  const endRecord = () => {
    endField()
    if (!(fields.length === 1 && fields[0] === '')) {
      records.push({ line: recordLine, fields })
    }
    fields = []
  }

  for (let index = 0; index < text.length; index++) {
    const char = text[index]

    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index++
        }
        else {
          quoted = false
          quoteClosed = true
        }
      }
      else {
        if (char === '\n') line++
        field += char
      }
      continue
    }

    if (quoteClosed && char !== ',' && char !== '\r' && char !== '\n') {
      throw new StudentImportCsvError('Format kutipan CSV tidak valid')
    }

    if (char === '"') {
      if (field.length > 0 || quoteClosed) {
        throw new StudentImportCsvError('Format kutipan CSV tidak valid')
      }
      quoted = true
    }
    else if (char === ',') {
      endField()
    }
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[index + 1] === '\n') index++
      endRecord()
      line++
      recordLine = line
    }
    else {
      field += char
    }
  }

  if (quoted) {
    throw new StudentImportCsvError('Kutipan CSV tidak ditutup')
  }
  if (field.length > 0 || fields.length > 0 || quoteClosed) {
    endRecord()
  }

  return records
}

const headerAliases: Record<string, 'name' | 'email' | 'password'> = {
  nama: 'name',
  name: 'name',
  email: 'email',
  password: 'password',
}

function getHeaderColumns(header: RawCsvRecord): Record<'name' | 'email' | 'password', number> {
  const columns: Partial<Record<'name' | 'email' | 'password', number>> = {}

  header.fields.forEach((raw, index) => {
    const key = headerAliases[raw.trim().toLowerCase()]
    if (key && columns[key] === undefined) {
      columns[key] = index
    }
  })

  if (header.fields.length !== 3 || columns.name === undefined || columns.email === undefined || columns.password === undefined) {
    throw new StudentImportCsvError('Kolom CSV wajib tepat: Nama, Email, Password')
  }

  return columns as Record<'name' | 'email' | 'password', number>
}

function parseStudentRows(csv: string): ParsedStudentRow[] {
  const records = parseCsvRecords(csv)
  if (records.length < 2) {
    throw new StudentImportCsvError('Berkas CSV harus memiliki header dan minimal satu baris data')
  }

  const header = records[0]
  if (!header) {
    throw new StudentImportCsvError('Berkas CSV harus memiliki header dan minimal satu baris data')
  }
  const columns = getHeaderColumns(header)
  const dataRecords = records.slice(1)
  if (dataRecords.length > MAX_IMPORT_ROWS) {
    throw new StudentImportCsvError(`Jumlah baris maksimal ${MAX_IMPORT_ROWS}`)
  }

  return dataRecords.map(record => ({
    line: record.line,
    columnCount: record.fields.length,
    name: record.fields[columns.name] ?? '',
    email: record.fields[columns.email] ?? '',
    password: record.fields[columns.password] ?? '',
  }))
}

function buildPreview(rows: StudentImportPreviewRow[]): StudentImportPreview {
  const invalid = rows.filter(row => row.error).length
  return { rows, summary: { total: rows.length, valid: rows.length - invalid, invalid } }
}

function validateRows(parsed: ParsedStudentRow[], existingEmails: Set<string>): StudentImportPreview {
  const seen = new Map<string, number>()
  const rows: StudentImportPreviewRow[] = parsed.map((row) => {
    if (row.columnCount !== 3) {
      return {
        line: row.line,
        name: row.name.trim(),
        email: row.email.trim(),
        error: 'Jumlah kolom harus tepat 3',
      }
    }

    const result = registrationSchema.safeParse({
      name: row.name,
      email: row.email,
      password: row.password,
    })

    if (!result.success) {
      return {
        line: row.line,
        name: row.name.trim(),
        email: row.email.trim(),
        error: result.error.issues[0]?.message ?? 'Data baris tidak valid',
      }
    }

    const email = result.data.email
    const firstLine = seen.get(email)
    if (firstLine === undefined) {
      seen.set(email, row.line)
    }
    else {
      return { line: row.line, name: result.data.name, email, error: `Email duplikat dengan baris ${firstLine}` }
    }
    if (existingEmails.has(email)) {
      return { line: row.line, name: result.data.name, email, error: 'Email sudah terdaftar' }
    }

    return { line: row.line, name: result.data.name, email }
  })

  return buildPreview(rows)
}

async function findExistingEmails(emails: string[]): Promise<Set<string>> {
  if (emails.length === 0) return new Set()
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { email: true },
  })
  return new Set(users.map(user => user.email))
}

export async function previewStudentImport(csv: string): Promise<StudentImportPreview> {
  const parsed = parseStudentRows(csv)
  const existingEmails = await findExistingEmails(parsed.map(row => row.email.trim().toLowerCase()))
  return validateRows(parsed, existingEmails)
}

export async function commitStudentImport(csv: string): Promise<StudentImportResult> {
  const parsed = parseStudentRows(csv)
  const existingEmails = await findExistingEmails(parsed.map(row => row.email.trim().toLowerCase()))
  const preview = validateRows(parsed, existingEmails)

  if (preview.summary.invalid > 0) {
    throw new StudentImportInvalidDataError(preview)
  }

  const passwordByLine = new Map(parsed.map(row => [row.line, row.password]))
  const users: ImportedStudent[] = preview.rows.map(row => ({
    name: row.name,
    email: row.email,
    role: 'STUDENT',
    status: 'APPROVED',
  }))

  const data = await Promise.all(preview.rows.map(async (row) => {
    const password = passwordByLine.get(row.line)
    if (password === undefined) {
      throw new StudentImportInvalidDataError(preview)
    }
    return {
      name: row.name,
      email: row.email,
      passwordHash: await hashPassword(password),
      role: 'STUDENT' as const,
      status: 'APPROVED' as const,
    }
  }))

  try {
    const created = await prisma.$transaction(async (transaction) => {
      const conflicting = await findExistingEmailsInTransaction(transaction, users.map(user => user.email))
      if (conflicting.size > 0) {
        throw new StudentImportDuplicateEmailError([...conflicting])
      }
      return transaction.user.createMany({ data })
    })

    return { created: created.count, students: users }
  }
  catch (error) {
    if (error instanceof StudentImportDuplicateEmailError) throw error
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new StudentImportDuplicateEmailError([])
    }
    throw error
  }
}

async function findExistingEmailsInTransaction(
  transaction: Prisma.TransactionClient,
  emails: string[],
): Promise<Set<string>> {
  const users = await transaction.user.findMany({
    where: { email: { in: emails } },
    select: { email: true },
  })
  return new Set(users.map(user => user.email))
}
