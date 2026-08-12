import { sql, recordAudit } from "./db.server";
import { hashPassword } from "./crypto.server";
import { requireCapability, toSessionUser } from "./auth.server";
import { ROLE_DEFAULTS, type Capability, type Role } from "./permissions";

export type AccountRow = {
  id: string;
  email: string;
  display_name: string;
  role: Role;
  status: "active" | "disabled" | "invited";
  capabilities: string[];
  last_active_at: string | null;
  created_at: string;
  password_hash: string | null;
};

export type Account = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  status: "active" | "disabled" | "invited";
  capabilities: Capability[];
  lastActiveAt: string | null;
  createdAt: string;
  hasPassword: boolean;
};

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    status: row.status,
    capabilities: (row.capabilities ?? []) as Capability[],
    lastActiveAt: row.last_active_at,
    createdAt: row.created_at,
    hasPassword: Boolean(row.password_hash),
  };
}

export async function listAccounts(): Promise<Account[]> {
  await requireCapability("settings.users");
  const rows = await sql<AccountRow>(
    `SELECT * FROM so_users WHERE deleted_at IS NULL ORDER BY created_at ASC`,
  );
  return rows.map(toAccount);
}

export async function createAccount(input: {
  email: string;
  displayName: string;
  role: Role;
  password: string;
  capabilities?: Capability[];
}): Promise<Account> {
  const actor = await requireCapability("settings.users");
  const caps = input.capabilities ?? ROLE_DEFAULTS[input.role];
  const hash = await hashPassword(input.password);
  const rows = await sql<AccountRow>(
    `INSERT INTO so_users (email, display_name, role, status, capabilities, password_hash)
     VALUES ($1,$2,$3,'active',$4,$5) RETURNING *`,
    [input.email.toLowerCase(), input.displayName, input.role, caps, hash],
  );
  await recordAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    action: "account.create",
    targetType: "user",
    targetId: rows[0]!.id,
    summary: `Created account ${input.email.toLowerCase()}`,
  });
  return toAccount(rows[0]!);
}

async function activeAdminCount(excludeId?: string): Promise<number> {
  const rows = await sql<{ count: string }>(
    `SELECT count(*)::text AS count FROM so_users
     WHERE deleted_at IS NULL AND status = 'active' AND role IN ('owner','admin')
     AND ($1::uuid IS NULL OR id <> $1::uuid)`,
    [excludeId ?? null],
  );
  return Number(rows[0]?.count ?? "0");
}

export async function updateAccount(input: {
  id: string;
  displayName?: string;
  role?: Role;
  status?: "active" | "disabled";
  capabilities?: Capability[];
  password?: string;
}): Promise<Account> {
  const actor = await requireCapability("settings.users");
  const existing = (
    await sql<AccountRow>(`SELECT * FROM so_users WHERE id = $1 AND deleted_at IS NULL`, [
      input.id,
    ])
  )[0];
  if (!existing) throw new Error("Account not found");

  const nextRole = input.role ?? existing.role;
  const nextStatus = input.status ?? existing.status;
  const losesAdmin =
    (existing.role === "owner" || existing.role === "admin") &&
    (nextRole === "operator" || nextRole === "viewer" || nextStatus !== "active");
  if (losesAdmin && (await activeAdminCount(existing.id)) === 0) {
    throw new Error("At least one active administrator must remain");
  }

  const hash = input.password ? await hashPassword(input.password) : null;
  const rows = await sql<AccountRow>(
    `UPDATE so_users SET
       display_name = COALESCE($2, display_name),
       role = COALESCE($3, role),
       status = COALESCE($4, status),
       capabilities = COALESCE($5, capabilities),
       password_hash = COALESCE($6, password_hash),
       updated_at = now()
     WHERE id = $1 RETURNING *`,
    [
      input.id,
      input.displayName ?? null,
      input.role ?? null,
      input.status ?? null,
      input.capabilities ?? null,
      hash,
    ],
  );
  await recordAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    action: "account.update",
    targetType: "user",
    targetId: input.id,
    summary: `Updated account ${existing.email}`,
  });
  return toAccount(rows[0]!);
}

export async function deleteAccount(id: string): Promise<{ ok: true }> {
  const actor = await requireCapability("settings.users");
  if (actor.id === id) throw new Error("You cannot delete your own account");
  const existing = (
    await sql<AccountRow>(`SELECT * FROM so_users WHERE id = $1 AND deleted_at IS NULL`, [id])
  )[0];
  if (!existing) throw new Error("Account not found");
  if (
    (existing.role === "owner" || existing.role === "admin") &&
    (await activeAdminCount(id)) === 0
  ) {
    throw new Error("At least one active administrator must remain");
  }
  await sql(
    `UPDATE so_users SET deleted_at = now(), status = 'disabled', updated_at = now() WHERE id = $1`,
    [id],
  );
  await recordAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    action: "account.delete",
    targetType: "user",
    targetId: id,
    summary: `Deleted account ${existing.email}`,
  });
  return { ok: true };
}

export type AuditEntry = {
  id: string;
  actorEmail: string | null;
  action: string;
  summary: string | null;
  createdAt: string;
};

export async function listAudit(limit = 50): Promise<AuditEntry[]> {
  await requireCapability("audit.view");
  const rows = await sql<{
    id: string;
    actor_email: string | null;
    action: string;
    summary: string | null;
    created_at: string;
  }>(
    `SELECT id, actor_email, action, summary, created_at FROM so_audit_events
     ORDER BY created_at DESC LIMIT $1`,
    [Math.min(limit, 200)],
  );
  return rows.map((r) => ({
    id: r.id,
    actorEmail: r.actor_email,
    action: r.action,
    summary: r.summary,
    createdAt: r.created_at,
  }));
}

export async function currentAccount(id: string): Promise<Account | null> {
  const rows = await sql<AccountRow>(`SELECT * FROM so_users WHERE id = $1`, [id]);
  return rows[0] ? toAccount(rows[0]) : null;
}

export { toSessionUser };