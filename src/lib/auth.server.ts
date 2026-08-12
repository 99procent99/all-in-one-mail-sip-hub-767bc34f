import { useSession } from "@tanstack/react-start/server";
import { sql, recordAudit, isDbConfigured } from "./db.server";
import { hashPassword, verifyPassword } from "./crypto.server";
import {
  ROLE_DEFAULTS,
  type Capability,
  type Role,
  type SessionUser,
} from "./permissions";

type SessionData = { userId?: string };

function sessionConfig() {
  const password = process.env["SESSION_SECRET"];
  if (!password) throw new Error("SESSION_SECRET is not set");
  return { password, name: "silver-ops-session", maxAge: 60 * 60 * 12 };
}

type UserRow = {
  id: string;
  email: string;
  display_name: string;
  role: Role;
  status: SessionUser["status"];
  capabilities: string[];
  password_hash: string | null;
  last_active_at: string | null;
  created_at: string;
};

export function toSessionUser(row: UserRow): SessionUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || row.email,
    role: row.role,
    status: row.status,
    capabilities: (row.capabilities ?? []) as Capability[],
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  if (!isDbConfigured()) return null;
  try {
    const session = await useSession<SessionData>(sessionConfig());
    const userId = session.data.userId;
    if (!userId) return null;
    const rows = await sql<UserRow>(
      `SELECT * FROM so_users WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
      [userId],
    );
    const row = rows[0];
    if (!row || row.status !== "active") return null;
    return toSessionUser(row);
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new Error("Not authenticated");
  return user;
}

export async function requireCapability(capability: Capability): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "owner" && !user.capabilities.includes(capability)) {
    throw new Error("You do not have permission to perform this action");
  }
  return user;
}

export async function needsBootstrap(): Promise<boolean> {
  const rows = await sql<{ count: string }>(
    `SELECT count(*)::text AS count FROM so_users WHERE deleted_at IS NULL`,
  );
  return (rows[0]?.count ?? "0") === "0";
}

export async function bootstrapOwner(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<SessionUser> {
  if (!(await needsBootstrap())) throw new Error("Setup has already been completed");
  const hash = await hashPassword(input.password);
  const rows = await sql<UserRow>(
    `INSERT INTO so_users (email, display_name, role, status, capabilities, password_hash)
     VALUES ($1,$2,'owner','active',$3,$4) RETURNING *`,
    [input.email.toLowerCase(), input.displayName, ROLE_DEFAULTS.owner, hash],
  );
  const user = toSessionUser(rows[0]!);
  await startSession(user.id);
  await recordAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "auth.bootstrap",
    summary: "Initial owner account created",
  });
  return user;
}

export async function startSession(userId: string): Promise<void> {
  const session = await useSession<SessionData>(sessionConfig());
  await session.update({ userId });
}

export async function signIn(email: string, password: string): Promise<SessionUser> {
  const rows = await sql<UserRow>(
    `SELECT * FROM so_users WHERE email = $1 AND deleted_at IS NULL LIMIT 1`,
    [email.toLowerCase()],
  );
  const row = rows[0];
  const ok = row?.password_hash ? await verifyPassword(password, row.password_hash) : false;
  if (!row || !ok) throw new Error("Invalid email or password");
  if (row.status !== "active") throw new Error("This account is not active");
  await startSession(row.id);
  await sql(`UPDATE so_users SET last_active_at = now() WHERE id = $1`, [row.id]);
  await recordAudit({
    actorId: row.id,
    actorEmail: row.email,
    action: "auth.sign_in",
    summary: "Signed in",
  });
  return toSessionUser(row);
}

export async function signOut(): Promise<void> {
  const session = await useSession<SessionData>(sessionConfig());
  await session.clear();
}