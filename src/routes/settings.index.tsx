import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { KeyRound, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { EmptyState, Panel } from "@/components/section";
import { StatusPill } from "@/components/status-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  fetchIntegrations,
  saveIntegrationFn,
  deleteIntegrationFn,
  testIntegrationFn,
  generateDkimFn,
} from "@/lib/api.functions";
import { useSession } from "@/hooks/use-session";
import { can } from "@/lib/permissions";

export const Route = createFileRoute("/settings/")({
  head: () => ({
    meta: [
      { title: "Integrations — Silver Operations" },
      {
        name: "description",
        content:
          "Connect SIP/PBX endpoints, SMTP and IMAP mailboxes, sending domains with DKIM, and DNS providers. Credentials stay encrypted server-side.",
      },
      { property: "og:title", content: "Integrations — Silver Operations" },
      { property: "og:description", content: "Configure your own SIP, mail and DNS providers." },
    ],
  }),
  component: SettingsPage,
});

type FieldSpec = { name: string; label: string; secret?: boolean; placeholder?: string };

const KINDS: {
  id: "sip" | "smtp" | "imap" | "mail_domain" | "dns";
  title: string;
  blurb: string;
  fields: FieldSpec[];
}[] = [
  {
    id: "sip",
    title: "SIP / PBX",
    blurb: "Asterisk AMI, FreePBX or VICIdial endpoint used for call control.",
    fields: [
      { name: "host", label: "Host", placeholder: "pbx.example.com" },
      { name: "port", label: "AMI port", placeholder: "5038" },
      { name: "username", label: "AMI username" },
      { name: "context", label: "Dial context", placeholder: "from-internal" },
      { name: "caller_id", label: "Default caller ID" },
      { name: "password", label: "AMI secret", secret: true },
    ],
  },
  {
    id: "smtp",
    title: "SMTP sender",
    blurb: "Outbound relay used for campaign and notification delivery.",
    fields: [
      { name: "host", label: "SMTP host", placeholder: "mail.example.com" },
      { name: "port", label: "Port", placeholder: "587" },
      { name: "username", label: "Username" },
      { name: "from_address", label: "From address", placeholder: "ops@example.com" },
      { name: "password", label: "Password", secret: true },
    ],
  },
  {
    id: "imap",
    title: "IMAP inbox",
    blurb: "Mailbox read connection for replies, bounces and inbox visibility.",
    fields: [
      { name: "host", label: "IMAP host", placeholder: "imap.example.com" },
      { name: "port", label: "Port", placeholder: "993" },
      { name: "username", label: "Username" },
      { name: "password", label: "Password", secret: true },
    ],
  },
  {
    id: "mail_domain",
    title: "Sending domain",
    blurb: "Domain-level authentication: DKIM selector plus SPF and DMARC verification.",
    fields: [
      { name: "domain", label: "Domain", placeholder: "example.com" },
      { name: "dkim_selector", label: "DKIM selector", placeholder: "silver" },
    ],
  },
  {
    id: "dns",
    title: "DNS provider",
    blurb: "Server-side adapter for reading zones and proposing record changes.",
    fields: [
      { name: "provider", label: "Provider", placeholder: "cloudflare" },
      { name: "zone_id", label: "Zone ID (optional)" },
      { name: "api_token", label: "API token", secret: true },
    ],
  },
];

function SettingsPage() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const user = session?.user ?? null;
  const mayEdit = can(user, "settings.integrations");
  const [openKind, setOpenKind] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [dkim, setDkim] = useState<{ host: string; record: string } | null>(null);

  const integrations = useQuery({
    queryKey: ["integrations"],
    queryFn: () => fetchIntegrations(),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["integrations"] });
    await queryClient.invalidateQueries({ queryKey: ["status"] });
  };

  const save = useMutation({
    mutationFn: (kind: (typeof KINDS)[number]) => {
      const config: Record<string, string> = {};
      const secrets: Record<string, string> = {};
      kind.fields.forEach((f) => {
        const value = form[f.name]?.trim();
        if (!value) return;
        if (f.secret) secrets[f.name] = value;
        else config[f.name] = value;
      });
      return saveIntegrationFn({
        data: {
          kind: kind.id,
          label: form["label"]?.trim() || config["host"] || config["domain"] || kind.title,
          config,
          secrets,
        },
      });
    },
    onSuccess: async () => {
      setForm({});
      setOpenKind(null);
      await invalidate();
    },
  });

  const test = useMutation({
    mutationFn: (id: string) => testIntegrationFn({ data: { id } }),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteIntegrationFn({ data: { id } }),
    onSuccess: invalidate,
  });
  const dkimGen = useMutation({
    mutationFn: (id: string) => generateDkimFn({ data: { id } }),
    onSuccess: async (res) => {
      setDkim({ host: res.host, record: res.record });
      await invalidate();
    },
  });

  return (
    <AppShell
      eyebrow="providers & credentials"
      title="Integrations"
      actions={
        can(user, "settings.users") ? (
          <div className="flex gap-2">
            <Link
              to="/settings/users"
              className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-secondary"
            >
              Users
            </Link>
            <Link
              to="/settings/audit"
              className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-secondary"
            >
              Audit log
            </Link>
          </div>
        ) : null
      }
    >
      <div className="space-y-6">
        {dkim && (
          <Panel title="Publish this DKIM record" description="Add it as a TXT record, then run Verify.">
            <p className="font-mono text-xs text-muted-foreground">{dkim.host}</p>
            <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-surface-2/60 p-3 font-mono text-xs">
              {dkim.record}
            </pre>
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => setDkim(null)}>
              Dismiss
            </Button>
          </Panel>
        )}

        {KINDS.map((kind) => {
          const rows = (integrations.data ?? []).filter((i) => i.kind === kind.id);
          return (
            <Panel
              key={kind.id}
              title={kind.title}
              description={kind.blurb}
              actions={
                mayEdit ? (
                  <Button
                    size="sm"
                    variant={openKind === kind.id ? "secondary" : "default"}
                    onClick={() => {
                      setForm({});
                      setOpenKind(openKind === kind.id ? null : kind.id);
                    }}
                  >
                    {openKind === kind.id ? "Cancel" : "Add connection"}
                  </Button>
                ) : null
              }
            >
              {openKind === kind.id && (
                <form
                  className="mb-5 grid gap-3 rounded-md border border-border bg-surface-2/40 p-4 md:grid-cols-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    save.mutate(kind);
                  }}
                >
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor={`${kind.id}-label`}>Display label</Label>
                    <Input
                      id={`${kind.id}-label`}
                      value={form["label"] ?? ""}
                      onChange={(e) => setForm({ ...form, label: e.target.value })}
                      placeholder={kind.title}
                    />
                  </div>
                  {kind.fields.map((f) => (
                    <div key={f.name} className="space-y-2">
                      <Label htmlFor={`${kind.id}-${f.name}`}>
                        {f.label}
                        {f.secret && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[10px] text-primary">
                            <KeyRound className="h-3 w-3" /> encrypted
                          </span>
                        )}
                      </Label>
                      <Input
                        id={`${kind.id}-${f.name}`}
                        type={f.secret ? "password" : "text"}
                        autoComplete="off"
                        placeholder={f.placeholder ?? ""}
                        value={form[f.name] ?? ""}
                        onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                      />
                    </div>
                  ))}
                  <div className="md:col-span-2">
                    <Button type="submit" size="sm" disabled={save.isPending}>
                      {save.isPending ? "Saving…" : "Save connection"}
                    </Button>
                    {save.isError && (
                      <span className="ml-3 text-xs text-danger">
                        {(save.error as Error).message.replace(/^Error:\s*/, "")}
                      </span>
                    )}
                  </div>
                </form>
              )}

              {rows.length === 0 ? (
                <EmptyState
                  title="Nothing connected"
                  description={`No ${kind.title.toLowerCase()} configured yet.`}
                />
              ) : (
                <ul className="divide-y divide-border">
                  {rows.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{i.label}</p>
                        <p className="truncate font-mono text-xs text-muted-foreground">
                          {Object.entries(i.config)
                            .map(([k, v]) => `${k}=${v}`)
                            .join("  ") || "no public config"}
                          {i.hasSecret ? "  · secret stored" : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill
                          state={
                            i.status === "connected"
                              ? "ok"
                              : i.status === "failed"
                                ? "danger"
                                : i.status === "degraded"
                                  ? "warn"
                                  : "idle"
                          }
                        >
                          {i.statusDetail ?? i.status}
                        </StatusPill>
                        {mayEdit && (
                          <>
                            {kind.id === "mail_domain" && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => dkimGen.mutate(i.id)}
                                disabled={dkimGen.isPending}
                              >
                                Generate DKIM
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => test.mutate(i.id)}
                              disabled={test.isPending}
                            >
                              Verify
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Remove connection"
                              onClick={() => remove.mutate(i.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          );
        })}
      </div>
    </AppShell>
  );
}