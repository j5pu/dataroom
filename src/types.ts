import type { Lang } from './i18n'

export type Bindings = {
  DB: D1Database
  FILES: KVNamespace // ficheros: clave "{operación}/{id}", máx. 25 MiB por fichero
  ASSETS: Fetcher
  APP_URL: string
  ADMIN_EMAILS: string // separados por comas
  MAIL_FROM: string
  RESEND_API_KEY: string // secreto: wrangler secret put RESEND_API_KEY
  E2E?: string // "1" solo en el entorno de pruebas
  TEST_OUTBOX?: KVNamespace // solo en el entorno de pruebas: buzón falso
}

export type User = { email: string; isAdmin: boolean }

export type Env = {
  Bindings: Bindings
  Variables: { user: User | null; lang: Lang }
}

export type Operation = { id: string; name: string; created_at: string }
export type Doc = {
  id: string
  operation_id: string
  folder: string
  title: string
  filename: string
  content_type: string
  size: number
  updated_at: string
}
export type Investor = { id: string; email: string; name: string; firm: string; created_at: string }
export type EventRow = {
  id: number
  at: string
  email: string | null
  operation_id: string | null
  document_id: string | null
  action: string
  detail: string | null
  ip: string | null
  country: string | null
}
