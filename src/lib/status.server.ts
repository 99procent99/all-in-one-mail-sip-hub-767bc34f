import { dbHealth, sql, isDbConfigured } from "./db.server";
import { getSessionUser } from "./auth.server";

export type ModuleStatus = {
  id: string;
  label: string;
  state: "operational" | "partial" | "not_configured" | "unknown";
  detail: string;
};

export type SystemStatus = {
  database: { configured: boolean; ok: boolean; detail: string };
  needsSetup: boolean;
  modules: ModuleStatus[];
  counts: { users: number; integrations: number; auditEvents: number };
  generatedAt: string;
};

export async function getSystemStatus(): Promise<SystemStatus> {
  const database = await dbHealth();
  const base: SystemStatus = {
    database,
    needsSetup: false,
    modules: [],
    counts: { users: 0, integrations: 0, auditEvents: 0 },
    generatedAt: new Date().toISOString(),
  };
  if (!isDbConfigured() || !database.ok) return base;

  const [users] = await sql<{ count: string }>(
    `SELECT count(*)::text AS count FROM so_users WHERE deleted_at IS NULL`,
  );
  const [audit] = await sql<{ count: string }>(
    `SELECT count(*)::text AS count FROM so_audit_events`,
  );
  const integrations = await sql<{ kind: string; status: string; label: string }>(
    `SELECT kind, status, label FROM so_integrations WHERE deleted_at IS NULL`,
  );

  const user = await getSessionUser();
  const forKind = (kinds: string[], label: string, id: string): ModuleStatus => {
    const rows = integrations.filter((i) => kinds.includes(i.kind));
    if (rows.length === 0)
      return { id, label, state: "not_configured", detail: "No provider connected" };
    const connected = rows.filter((r) => r.status === "connected").length;
    if (connected === rows.length)
      return { id, label, state: "operational", detail: `${connected} connection(s) verified` };
    return {
      id,
      label,
      state: "partial",
      detail: `${connected}/${rows.length} connection(s) verified`,
    };
  };

  return {
    ...base,
    needsSetup: Number(users?.count ?? "0") === 0,
    counts: {
      users: Number(users?.count ?? "0"),
      integrations: integrations.length,
      auditEvents: Number(audit?.count ?? "0"),
    },
    modules: [
      forKind(["sip"], "SilverCall Center", "calls"),
      {
        id: "leads",
        label: "SilverLeads CRM",
        state: user ? "operational" : "unknown",
        detail: "Local persistence ready — lead pipeline lands in step 4",
      },
      forKind(["smtp", "imap", "mail_domain"], "SilverMailer", "mailer"),
      forKind(["dns"], "SilverHost", "host"),
    ],
  };
}