import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { EmptyState, Metric, Panel } from "@/components/section";
import { StatusPill } from "@/components/status-dot";
import { fetchIntegrations } from "@/lib/api.functions";
import { useSession } from "@/hooks/use-session";
import { can } from "@/lib/permissions";

export const Route = createFileRoute("/mailer")({
  head: () => ({
    meta: [
      { title: "SilverMailer — Silver Operations" },
      {
        name: "description",
        content:
          "Configurable sending domains with DKIM, SPF and DMARC status, SMTP delivery and IMAP inbox connections on your own mail infrastructure.",
      },
      { property: "og:title", content: "SilverMailer — Silver Operations" },
      { property: "og:description", content: "Self-hosted SMTP, IMAP and DKIM operations." },
    ],
  }),
  component: MailerPage,
});

function MailerPage() {
  const { data: session } = useSession();
  const integrations = useQuery({
    queryKey: ["integrations"],
    queryFn: () => fetchIntegrations(),
    enabled: can(session?.user ?? null, "settings.view"),
  });
  const all = integrations.data ?? [];
  const domains = all.filter((i) => i.kind === "mail_domain");
  const smtp = all.filter((i) => i.kind === "smtp");
  const imap = all.filter((i) => i.kind === "imap");

  return (
    <AppShell eyebrow="authorized mail operations" title="SilverMailer">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Sending domains" value={String(domains.length)} />
          <Metric label="SMTP senders" value={String(smtp.length)} />
          <Metric label="IMAP inboxes" value={String(imap.length)} />
          <Metric label="Suppressed addresses" value="0" />
        </div>

        <Panel
          title="Sending domains & authentication"
          description="Each domain tracks its own DKIM selector, SPF and DMARC state. DKIM keys are generated in-panel; the private half is encrypted and never leaves the server."
          actions={
            <Link to="/settings" className="text-xs text-primary hover:underline">
              Configure domains
            </Link>
          }
        >
          {domains.length === 0 ? (
            <EmptyState
              title="No sending domain configured"
              description="Add a domain in Settings, generate a DKIM keypair, publish the DNS records and run a verification check."
            />
          ) : (
            <ul className="divide-y divide-border">
              {domains.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium">{d.config["domain"]}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      selector: {d.config["dkim_selector"] ?? "not generated"}
                    </p>
                  </div>
                  <StatusPill
                    state={
                      d.status === "connected" ? "ok" : d.status === "failed" ? "danger" : "warn"
                    }
                  >
                    {d.statusDetail ?? d.status}
                  </StatusPill>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Campaigns & deliverability"
          description="Campaign scheduling, throttling, bounce and unsubscribe handling."
        >
          <EmptyState
            title="No campaigns"
            description="Campaign sending is enabled once at least one sending domain is fully authenticated. Only permission-based business mail to consented recipients is supported."
          />
        </Panel>
      </div>
    </AppShell>
  );
}