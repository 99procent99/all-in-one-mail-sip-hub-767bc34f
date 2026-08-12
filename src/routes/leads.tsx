import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { EmptyState, Metric, Panel } from "@/components/section";

export const Route = createFileRoute("/leads")({
  head: () => ({
    meta: [
      { title: "SilverLeads CRM — Silver Operations" },
      {
        name: "description",
        content:
          "Lead intake, CSV import, filtering, ownership and consent-aware contact workflows for authorized business use.",
      },
      { property: "og:title", content: "SilverLeads CRM — Silver Operations" },
      { property: "og:description", content: "Consent-aware lead management, self-hosted." },
    ],
  }),
  component: LeadsPage,
});

function LeadsPage() {
  return (
    <AppShell eyebrow="lead operations" title="SilverLeads CRM">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Leads" value="0" />
          <Metric label="Import batches" value="0" />
          <Metric label="Suppressed / opted out" value="0" />
          <Metric label="Contacted this week" value="0" />
        </div>

        <Panel title="Lead pipeline" description="Intake, import, filtering and contact history.">
          <EmptyState
            title="No leads yet"
            description="The lead schema, CSV import with column mapping, dedupe strategy and field-level permissions are built in step 4. Identity, audit and suppression foundations are already in place underneath."
          />
        </Panel>

        <Panel title="Data protection rules applied" >
          <ul className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
            <li>• Field-level visibility follows each operator's capabilities.</li>
            <li>• Full email and phone values are never written to logs.</li>
            <li>• Imports cannot bypass suppression or consent checks.</li>
            <li>• Deletions are soft by default to preserve audit history.</li>
          </ul>
        </Panel>
      </div>
    </AppShell>
  );
}