import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Metric, Panel } from "@/components/section";
import { Softphone } from "@/components/softphone";
import { SipSettings } from "@/components/sip-settings";
import { emptyConfig, loadSipConfig, saveSipConfig, type SipConfig } from "@/lib/sip-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/calls")({
  head: () => ({
    meta: [
      { title: "SilverCall Center — WebRTC softphone" },
      {
        name: "description",
        content:
          "Connect your own SIP providers and let multiple agents place and receive calls straight from the browser over WebRTC.",
      },
      { property: "og:title", content: "SilverCall Center — WebRTC softphone" },
      {
        property: "og:description",
        content: "Bring your own SIP trunk and run multi-agent browser calling.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CallsPage,
});

function CallsInner() {
  const [config, setConfig] = useState<SipConfig>(emptyConfig);
  const [tab, setTab] = useState<"phone" | "providers">("phone");

  useEffect(() => {
    setConfig(loadSipConfig());
  }, []);

  const update = (next: SipConfig) => {
    setConfig(next);
    saveSipConfig(next);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="SIP providers" value={String(config.providers.length)} />
        <Metric label="Agent seats" value={String(config.agents.length)} />
        <Metric label="Transport" value="WebRTC" hint="SIP over secure WebSocket" />
        <Metric label="Concurrency" value="Per seat" hint="One registration per browser" />
      </div>

      <div className="flex gap-2">
        {(
          [
            ["phone", "Softphone"],
            ["providers", "Providers & seats"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm transition-colors",
              tab === id
                ? "border-primary/50 bg-primary/10 text-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "phone" ? (
        config.agents.length === 0 ? (
          <Panel
            title="No agent seats yet"
            description="Add your SIP provider and one seat per agent, then register from this page to start calling."
          >
            <button
              onClick={() => setTab("providers")}
              className="text-sm text-primary hover:underline"
            >
              Configure providers & seats
            </button>
          </Panel>
        ) : (
          <Softphone config={config} />
        )
      ) : (
        <SipSettings config={config} onChange={update} />
      )}

      <Panel
        title="Compliance boundary"
        description="Outbound dialing stays gated on explicit permissions and consent state."
      >
        <ul className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
          <li>• Dialing requires the calls.dial capability per operator.</li>
          <li>• Suppression and do-not-call state is shared with SilverLeads and SilverMailer.</li>
          <li>• Custom caller ID is only used when your trunk explicitly permits it.</li>
          <li>
            • Server-side call records land in{" "}
            <Link to="/settings" className="text-primary hover:underline">
              Settings
            </Link>{" "}
            once Postgres is connected.
          </li>
        </ul>
      </Panel>
    </div>
  );
}

function CallsPage() {
  return (
    <AppShell eyebrow="authorized calling" title="SilverCall Center">
      <ClientOnly fallback={<p className="label-eyebrow">Loading softphone…</p>}>
        <CallsInner />
      </ClientOnly>
    </AppShell>
  );
}
