import { Pool } from "pg";

let pool: Pool | null = null;
let schemaReady: Promise<void> | null = null;

export class DbNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not configured");
    this.name = "DbNotConfiguredError";
  }
}

export function isDbConfigured(): boolean {
  return Boolean(process.env["DATABASE_URL"]);
}

function getPool(): Pool {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new DbNotConfiguredError();
  if (!pool) {
    pool = new Pool({
      connectionString: url,
      max: 3,
      ssl: url.includes("sslmode=disable") ? undefined : { rejectUnauthorized: false },
    });
  }
  return pool;
}

const SCHEMA = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS so_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  display_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'viewer',
  status text NOT NULL DEFAULT 'active',
  capabilities text[] NOT NULL DEFAULT '{}',
  password_hash text,
  last_active_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS so_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  actor_email text,
  action text NOT NULL,
  target_type text,
  target_id text,
  summary text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS so_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  label text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  secret_ciphertext text,
  status text NOT NULL DEFAULT 'not_configured',
  status_detail text,
  last_checked_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS so_audit_created_idx ON so_audit_events (created_at DESC);
`;

async function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = getPool()
      .query(SCHEMA)
      .then(() => undefined)
      .catch((err) => {
        schemaReady = null;
        throw err;
      });
  }
  return schemaReady;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureSchema();
  const result = await getPool().query(text, params as never[]);
  return result.rows as T[];
}

export async function dbHealth(): Promise<{
  configured: boolean;
  ok: boolean;
  detail: string;
}> {
  if (!isDbConfigured()) {
    return { configured: false, ok: false, detail: "DATABASE_URL is not set" };
  }
  try {
    await sql("SELECT 1");
    return { configured: true, ok: true, detail: "Connected" };
  } catch (err) {
    return {
      configured: true,
      ok: false,
      detail: err instanceof Error ? err.message.slice(0, 200) : "Connection failed",
    };
  }
}

export async function recordAudit(entry: {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  summary?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await sql(
      `INSERT INTO so_audit_events (actor_id, actor_email, action, target_type, target_id, summary, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        entry.actorId ?? null,
        entry.actorEmail ?? null,
        entry.action,
        entry.targetType ?? null,
        entry.targetId ?? null,
        entry.summary ?? null,
        JSON.stringify(entry.metadata ?? {}),
      ],
    );
  } catch {
    // Auditing must never break the request path.
  }
}