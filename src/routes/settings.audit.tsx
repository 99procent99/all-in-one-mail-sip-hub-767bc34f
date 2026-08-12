import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/section";
import { fetchAudit } from "@/lib/api.functions";

export const Route = createFileRoute("/settings/audit")({
  head: () => ({
    meta: [
      { title: "Audit log — Silver Operations" },
      {
        name: "description",
        content: "Immutable record of privileged actions across every Silver Operations module.",
      },
      { property: "og:title", content: "Audit log — Silver Operations" },
      { property: "og:description", content: "Who did what, where and when." },
    ],
  }),
  component: AuditPage,
});

function AuditPage() {
  const audit = useQuery({ queryKey: ["audit"], queryFn: () => fetchAudit() });

  return (
    <AppShell
      eyebrow="accountability"
      title="Audit log"
      actions={
        <Link
          to="/settings"
          className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-secondary"
        >
          Integrations
        </Link>
      }
    >
      <Panel>
        <ul className="divide-y divide-border">
          {(audit.data ?? []).map((e) => (
            <li key={e.id} className="grid gap-1 py-3 md:grid-cols-[10rem_1fr_12rem] md:items-center">
              <span className="font-mono text-xs text-primary">{e.action}</span>
              <span className="text-sm text-muted-foreground">{e.summary ?? "—"}</span>
              <span className="text-xs text-muted-foreground md:text-right">
                {e.actorEmail ?? "system"} · {new Date(e.createdAt).toLocaleString()}
              </span>
            </li>
          ))}
          {audit.data?.length === 0 && (
            <li className="py-3 text-sm text-muted-foreground">No audit events yet.</li>
          )}
        </ul>
      </Panel>
    </AppShell>
  );
}