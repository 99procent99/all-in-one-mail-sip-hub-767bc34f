import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { EmptyState, Metric, Panel } from "@/components/section";
import { StatusPill } from "@/components/status-dot";
import { fetchIntegrations } from "@/lib/api.functions";
import { useSession } from "@/hooks/use-session";
import { can } from "@/lib/permissions";

export const Route = createFileRoute("/host")({
  head: () => ({
    meta: [
      { title: "SilverHost — Silver Operations" },
      {
        name: "description",
        content:
          "Domains, DNS zones, certificates and hosted pages managed through a server-side provider adapter with an audit trail.",
      },
      { property: "og:title", content: "SilverHost — Silver Operations" },
      { property: "og:description", content: "Domains and DNS operations, self-hosted." },
    ],
  }),
  component: HostPage,
});

function HostPage() {
  const { data: session } = useSession();
  const integrations = useQuery({
    queryKey: ["integrations"],
    queryFn: () => fetchIntegrations(),
    enabled: can(session?.user ?? null, "settings.view"),
  });
  const dns = (integrations.data ?? []).filter((i) => i.kind === "dns");

  return (
    <AppShell eyebrow="domains & hosting" title="SilverHost">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="DNS providers" value={String(dns.length)} />
          <Metric label="Domains" value="0" />
          <Metric label="Hosted pages" value="0" />
          <Metric label="Certificates expiring" value="0" />
        </div>

        <Panel
          title="DNS providers"
          description="Provider API tokens are stored encrypted and used only from the server. DNS writes always require explicit confirmation."
          actions={
            <Link to="/settings" className="text-xs text-primary hover:underline">
              Manage providers
            </Link>
          }
        >
          {dns.length === 0 ? (
            <EmptyState
              title="No DNS provider connected"
              description="Connect Cloudflare (or another supported provider) in Settings to read zones and propose record changes."
            />
          ) : (
            <ul className="divide-y divide-border">
              {dns.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium">{d.label}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {d.config["provider"] ?? "cloudflare"}
                    </p>
                  </div>
                  <StatusPill state={d.status === "connected" ? "ok" : "warn"}>
                    {d.statusDetail ?? d.status}
                  </StatusPill>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Hosted pages" description="Sites linked to verified domains.">
          <EmptyState
            title="No hosted pages"
            description="Page publishing, domain linking and certificate monitoring arrive in step 6, on top of the provider adapter configured here."
          />
        </Panel>
      </div>
    </AppShell>
  );
}