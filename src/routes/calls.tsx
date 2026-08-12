import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { EmptyState, Metric, Panel } from "@/components/section";
import { StatusPill } from "@/components/status-dot";
import { fetchIntegrations } from "@/lib/api.functions";
import { useSession } from "@/hooks/use-session";
import { can } from "@/lib/permissions";

export const Route = createFileRoute("/calls")({
  head: () => ({
    meta: [
      { title: "SilverCall Center — Silver Operations" },
      {
        name: "description",
        content:
          "Asterisk, FreePBX and VICIdial call operations: campaigns, queues, agents and dispositions on your own SIP infrastructure.",
      },
      { property: "og:title", content: "SilverCall Center — Silver Operations" },
      { property: "og:description", content: "Authorized SIP call operations, self-hosted." },
    ],
  }),
  component: CallsPage,
});

function CallsPage() {
  const { data: session } = useSession();
  const integrations = useQuery({
    queryKey: ["integrations"],
    queryFn: () => fetchIntegrations(),
    enabled: can(session?.user ?? null, "settings.view"),
  });
  const sip = (integrations.data ?? []).filter((i) => i.kind === "sip");

  return (
    <AppShell eyebrow="authorized calling" title="SilverCall Center">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="SIP trunks / PBX links" value={String(sip.length)} />
          <Metric label="Active campaigns" value="0" hint="Campaign engine lands in step 3" />
          <Metric label="Agents online" value="0" hint="Requires a connected PBX" />
          <Metric label="Calls today" value="0" hint="No call records yet" />
        </div>

        <Panel
          title="PBX connections"
          description="Asterisk AMI/ARI, FreePBX or VICIdial endpoints. Credentials are encrypted at rest and only ever used server-side."
          actions={
            <Link to="/settings" className="text-xs text-primary hover:underline">
              Manage connections
            </Link>
          }
        >
          {sip.length === 0 ? (
            <EmptyState
              title="No PBX connected"
              description="Add your Asterisk/FreePBX host, AMI port and credentials in Settings. Until a PBX is connected the dialer stays disabled — the panel will not pretend a call was placed."
            />
          ) : (
            <ul className="divide-y divide-border">
              {sip.map((i) => (
                <li key={i.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium">{i.label}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {i.config["host"]}:{i.config["port"] ?? "5038"}
                    </p>
                  </div>
                  <StatusPill state={i.status === "connected" ? "ok" : "warn"}>
                    {i.statusDetail ?? i.status}
                  </StatusPill>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Compliance boundary"
          description="Outbound dialing is gated on explicit permissions and consent state."
        >
          <ul className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
            <li>• Dialing requires the calls.dial capability per operator.</li>
            <li>• Suppression and do-not-call state is shared with SilverLeads and SilverMailer.</li>
            <li>• Custom caller ID is only offered when the trunk explicitly permits it.</li>
            <li>• Every call-control action is written to the audit log.</li>
          </ul>
        </Panel>
      </div>
    </AppShell>
  );
}