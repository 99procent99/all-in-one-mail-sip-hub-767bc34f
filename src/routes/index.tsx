import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { Metric, Panel } from "@/components/section";
import { StatusPill, type StatusTone } from "@/components/status-dot";
import { fetchSystemStatus, fetchAudit } from "@/lib/api.functions";
import { useSession } from "@/hooks/use-session";
import { can } from "@/lib/permissions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Live Metrics — Silver Operations" },
      {
        name: "description",
        content:
          "Cross-module operational visibility for calls, leads, mail and hosting on your own infrastructure.",
      },
      { property: "og:title", content: "Live Metrics — Silver Operations" },
      {
        property: "og:description",
        content: "Self-hosted operations panel for SIP calling, CRM, mail and domains.",
      },
    ],
  }),
  component: Dashboard,
});

const TONE: Record<string, StatusTone> = {
  operational: "ok",
  partial: "warn",
  not_configured: "idle",
  unknown: "idle",
};

function Dashboard() {
  const { data: session } = useSession();
  const status = useQuery({ queryKey: ["status"], queryFn: () => fetchSystemStatus() });
  const audit = useQuery({
    queryKey: ["audit"],
    queryFn: () => fetchAudit(),
    enabled: can(session?.user ?? null, "audit.view"),
  });

  const s = status.data;

  return (
    <AppShell eyebrow="cross-module visibility" title="Live Metrics">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="Database"
            value={s?.database.ok ? "Connected" : s?.database.configured ? "Error" : "Not set"}
            hint={s?.database.detail}
          />
          <Metric label="Operator accounts" value={String(s?.counts.users ?? "—")} />
          <Metric label="Provider connections" value={String(s?.counts.integrations ?? "—")} />
          <Metric label="Audit events" value={String(s?.counts.auditEvents ?? "—")} />
        </div>

        <Panel
          title="Module status"
          description="States are derived from real provider connections. Nothing here is simulated — a module reads “not configured” until its provider is connected and verified."
        >
          <div className="grid gap-3 md:grid-cols-2">
            {(s?.modules ?? []).map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-md border border-border bg-surface-2/40 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium">{m.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{m.detail}</p>
                </div>
                <StatusPill state={TONE[m.state] ?? "idle"}>
                  {m.state.replace("_", " ")}
                </StatusPill>
              </div>
            ))}
            {!s && <p className="text-sm text-muted-foreground">Loading module status…</p>}
          </div>
        </Panel>

        {can(session?.user ?? null, "audit.view") && (
          <Panel
            title="Recent activity"
            description="Every privileged action is recorded with actor, target and timestamp."
            actions={
              <Link to="/settings/audit" className="text-xs text-primary hover:underline">
                Full audit log
              </Link>
            }
          >
            <ul className="divide-y divide-border">
              {(audit.data ?? []).slice(0, 8).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                  <span className="truncate">
                    <span className="font-mono text-xs text-primary">{e.action}</span>{" "}
                    <span className="text-muted-foreground">{e.summary ?? ""}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {new Date(e.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
              {audit.data?.length === 0 && (
                <li className="py-3 text-sm text-muted-foreground">No activity recorded yet.</li>
              )}
            </ul>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
