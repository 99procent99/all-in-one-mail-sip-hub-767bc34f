import { sql, recordAudit } from "./db.server";
import { encryptSecret, decryptSecret } from "./crypto.server";
import { requireCapability } from "./auth.server";

export type IntegrationKind = "sip" | "smtp" | "imap" | "mail_domain" | "dns";

export type IntegrationStatus =
  | "not_configured"
  | "configured"
  | "connected"
  | "degraded"
  | "failed";

export type Integration = {
  id: string;
  kind: IntegrationKind;
  label: string;
  config: Record<string, string>;
  hasSecret: boolean;
  status: IntegrationStatus;
  statusDetail: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
};

type Row = {
  id: string;
  kind: IntegrationKind;
  label: string;
  config: Record<string, string>;
  secret_ciphertext: string | null;
  status: IntegrationStatus;
  status_detail: string | null;
  last_checked_at: string | null;
  created_at: string;
};

/** Secret values never leave the server. */
function toIntegration(row: Row): Integration {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    config: row.config ?? {},
    hasSecret: Boolean(row.secret_ciphertext),
    status: row.status,
    statusDetail: row.status_detail,
    lastCheckedAt: row.last_checked_at,
    createdAt: row.created_at,
  };
}

export async function listIntegrations(): Promise<Integration[]> {
  await requireCapability("settings.view");
  const rows = await sql<Row>(
    `SELECT * FROM so_integrations WHERE deleted_at IS NULL ORDER BY kind, created_at`,
  );
  return rows.map(toIntegration);
}

export async function saveIntegration(input: {
  id?: string;
  kind: IntegrationKind;
  label: string;
  config: Record<string, string>;
  secrets?: Record<string, string>;
}): Promise<Integration> {
  const actor = await requireCapability("settings.integrations");
  const cipher =
    input.secrets && Object.keys(input.secrets).length
      ? await encryptSecret(JSON.stringify(input.secrets))
      : null;

  const rows = input.id
    ? await sql<Row>(
        `UPDATE so_integrations SET label=$2, config=$3, secret_ciphertext=COALESCE($4, secret_ciphertext),
           status='configured', status_detail='Saved, not yet verified', updated_at=now()
         WHERE id=$1 RETURNING *`,
        [input.id, input.label, JSON.stringify(input.config), cipher],
      )
    : await sql<Row>(
        `INSERT INTO so_integrations (kind, label, config, secret_ciphertext, status, status_detail)
         VALUES ($1,$2,$3,$4,'configured','Saved, not yet verified') RETURNING *`,
        [input.kind, input.label, JSON.stringify(input.config), cipher],
      );

  await recordAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    action: input.id ? "integration.update" : "integration.create",
    targetType: "integration",
    targetId: rows[0]!.id,
    summary: `${input.kind} connection "${input.label}" saved`,
  });
  return toIntegration(rows[0]!);
}

export async function deleteIntegration(id: string): Promise<{ ok: true }> {
  const actor = await requireCapability("settings.integrations");
  await sql(`UPDATE so_integrations SET deleted_at=now(), updated_at=now() WHERE id=$1`, [id]);
  await recordAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    action: "integration.delete",
    targetType: "integration",
    targetId: id,
  });
  return { ok: true };
}

async function dnsTxt(name: string): Promise<string[]> {
  const res = await fetch(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`,
    { headers: { accept: "application/dns-json" } },
  );
  if (!res.ok) return [];
  const json = (await res.json()) as { Answer?: { data: string }[] };
  return (json.Answer ?? []).map((a) => a.data.replace(/^"|"$/g, ""));
}

async function checkMailDomain(config: Record<string, string>) {
  const domain = config["domain"];
  const selector = config["dkim_selector"] || "silver";
  if (!domain) return { status: "failed" as const, detail: "No domain configured" };
  const [spf, dkim, dmarc] = await Promise.all([
    dnsTxt(domain),
    dnsTxt(`${selector}._domainkey.${domain}`),
    dnsTxt(`_dmarc.${domain}`),
  ]);
  const hasSpf = spf.some((r) => r.startsWith("v=spf1"));
  const hasDkim = dkim.some((r) => r.includes("p="));
  const hasDmarc = dmarc.some((r) => r.startsWith("v=DMARC1"));
  const missing = [
    !hasSpf ? "SPF" : null,
    !hasDkim ? "DKIM" : null,
    !hasDmarc ? "DMARC" : null,
  ].filter(Boolean);
  if (missing.length === 0) {
    return { status: "connected" as const, detail: "SPF, DKIM and DMARC published" };
  }
  return {
    status: missing.length === 3 ? ("failed" as const) : ("degraded" as const),
    detail: `Missing DNS records: ${missing.join(", ")}`,
  };
}

async function checkCloudflare(secrets: Record<string, string>) {
  const token = secrets["api_token"];
  if (!token) return { status: "failed" as const, detail: "No API token stored" };
  const res = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
    headers: { authorization: `Bearer ${token}` },
  });
  if (res.ok) return { status: "connected" as const, detail: "API token valid" };
  return { status: "failed" as const, detail: `Provider rejected the token (${res.status})` };
}

export async function testIntegration(id: string): Promise<Integration> {
  const actor = await requireCapability("settings.integrations");
  const row = (
    await sql<Row>(`SELECT * FROM so_integrations WHERE id=$1 AND deleted_at IS NULL`, [id])
  )[0];
  if (!row) throw new Error("Connection not found");

  let secrets: Record<string, string> = {};
  if (row.secret_ciphertext) {
    try {
      secrets = JSON.parse(await decryptSecret(row.secret_ciphertext)) as Record<string, string>;
    } catch {
      secrets = {};
    }
  }

  let result: { status: IntegrationStatus; detail: string };
  try {
    if (row.kind === "mail_domain") {
      result = await checkMailDomain(row.config ?? {});
    } else if (row.kind === "dns") {
      result = await checkCloudflare(secrets);
    } else {
      // SIP/SMTP/IMAP need a raw TCP socket, which the panel process performs at
      // send/dial time. We report configuration state honestly instead of faking a probe.
      const host = row.config?.["host"];
      result = host
        ? {
            status: "configured",
            detail: `Credentials stored for ${host}. Live socket check runs on the self-hosted worker.`,
          }
        : { status: "failed", detail: "No host configured" };
    }
  } catch (err) {
    result = {
      status: "failed",
      detail: err instanceof Error ? err.message.slice(0, 180) : "Check failed",
    };
  }

  const updated = await sql<Row>(
    `UPDATE so_integrations SET status=$2, status_detail=$3, last_checked_at=now(), updated_at=now()
     WHERE id=$1 RETURNING *`,
    [id, result.status, result.detail],
  );
  await recordAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    action: "integration.test",
    targetType: "integration",
    targetId: id,
    summary: `${row.label}: ${result.status}`,
  });
  return toIntegration(updated[0]!);
}

function chunk(value: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < value.length; i += size) out.push(value.slice(i, i + size));
  return out;
}

export async function generateDkim(input: { id: string }): Promise<{
  selector: string;
  record: string;
  host: string;
}> {
  const actor = await requireCapability("settings.integrations");
  const row = (
    await sql<Row>(`SELECT * FROM so_integrations WHERE id=$1 AND deleted_at IS NULL`, [input.id])
  )[0];
  if (!row || row.kind !== "mail_domain") throw new Error("Mail domain not found");

  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  let bin = "";
  spki.forEach((b) => (bin += String.fromCharCode(b)));
  const publicKey = btoa(bin);
  let privBin = "";
  pkcs8.forEach((b) => (privBin += String.fromCharCode(b)));
  const privatePem = `-----BEGIN PRIVATE KEY-----\n${chunk(btoa(privBin), 64).join("\n")}\n-----END PRIVATE KEY-----`;

  const selector = row.config?.["dkim_selector"] || "silver";
  const domain = row.config?.["domain"] ?? "";
  const record = `v=DKIM1; k=rsa; p=${publicKey}`;

  const existingSecrets: Record<string, string> = row.secret_ciphertext
    ? (JSON.parse(await decryptSecret(row.secret_ciphertext)) as Record<string, string>)
    : {};
  existingSecrets["dkim_private_key"] = privatePem;

  await sql(
    `UPDATE so_integrations SET config = config || $2::jsonb, secret_ciphertext=$3, updated_at=now()
     WHERE id=$1`,
    [
      input.id,
      JSON.stringify({ dkim_selector: selector, dkim_public_key: publicKey }),
      await encryptSecret(JSON.stringify(existingSecrets)),
    ],
  );
  await recordAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    action: "integration.dkim_generate",
    targetType: "integration",
    targetId: input.id,
    summary: `Generated DKIM key for ${domain}`,
  });
  return { selector, record, host: `${selector}._domainkey.${domain}` };
}