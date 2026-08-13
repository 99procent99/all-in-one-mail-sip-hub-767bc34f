import { useState } from "react";
import { Panel, EmptyState } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trash2, Plus } from "lucide-react";
import { newId, type SipAgent, type SipConfig, type SipProvider } from "@/lib/sip-store";

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="label-eyebrow">{label}</Label>
      <Input
        type={type}
        value={value}
        placeholder={placeholder ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

const emptyProvider = (): SipProvider => ({
  id: newId(),
  label: "",
  wsServer: "",
  sipDomain: "",
  stunServers: "stun:stun.l.google.com:19302",
});

const emptyAgent = (providerId: string): SipAgent => ({
  id: newId(),
  providerId,
  label: "",
  username: "",
  password: "",
});

export function SipSettings({
  config,
  onChange,
}: {
  config: SipConfig;
  onChange: (next: SipConfig) => void;
}) {
  const [draftProvider, setDraftProvider] = useState<SipProvider>(emptyProvider);
  const [draftAgent, setDraftAgent] = useState<SipAgent>(() =>
    emptyAgent(config.providers[0]?.id ?? ""),
  );

  const addProvider = () => {
    if (!draftProvider.label || !draftProvider.wsServer || !draftProvider.sipDomain) return;
    onChange({ ...config, providers: [...config.providers, draftProvider] });
    setDraftProvider(emptyProvider());
  };

  const removeProvider = (id: string) =>
    onChange({
      providers: config.providers.filter((p) => p.id !== id),
      agents: config.agents.filter((a) => a.providerId !== id),
    });

  const addAgent = () => {
    if (!draftAgent.providerId || !draftAgent.label || !draftAgent.username) return;
    onChange({ ...config, agents: [...config.agents, draftAgent] });
    setDraftAgent(emptyAgent(draftAgent.providerId));
  };

  return (
    <div className="space-y-6">
      <Panel
        title="SIP providers"
        description="Your own trunk, Asterisk/FreePBX or VICIdial box. WebRTC needs a secure SIP-over-WebSocket endpoint (wss://) and a valid TLS certificate on that host."
      >
        {config.providers.length === 0 ? (
          <EmptyState
            title="No provider yet"
            description="Add the WebSocket URL and SIP domain of your PBX or provider below to enable browser calling."
          />
        ) : (
          <ul className="divide-y divide-border">
            {config.providers.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{p.label}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {p.wsServer} · {p.sipDomain}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => removeProvider(p.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 grid gap-4 border-t border-border pt-5 md:grid-cols-2">
          <Field
            label="Name"
            value={draftProvider.label}
            onChange={(v) => setDraftProvider({ ...draftProvider, label: v })}
            placeholder="Main trunk"
          />
          <Field
            label="SIP domain / realm"
            value={draftProvider.sipDomain}
            onChange={(v) => setDraftProvider({ ...draftProvider, sipDomain: v })}
            placeholder="pbx.example.com"
          />
          <Field
            label="WebSocket URL (wss)"
            value={draftProvider.wsServer}
            onChange={(v) => setDraftProvider({ ...draftProvider, wsServer: v })}
            placeholder="wss://pbx.example.com:8089/ws"
          />
          <Field
            label="STUN servers (comma separated)"
            value={draftProvider.stunServers}
            onChange={(v) => setDraftProvider({ ...draftProvider, stunServers: v })}
          />
          <Field
            label="TURN URL (optional)"
            value={draftProvider.turnUrl ?? ""}
            onChange={(v) => setDraftProvider({ ...draftProvider, turnUrl: v })}
            placeholder="turn:turn.example.com:3478"
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="TURN user"
              value={draftProvider.turnUsername ?? ""}
              onChange={(v) => setDraftProvider({ ...draftProvider, turnUsername: v })}
            />
            <Field
              label="TURN password"
              type="password"
              value={draftProvider.turnPassword ?? ""}
              onChange={(v) => setDraftProvider({ ...draftProvider, turnPassword: v })}
            />
          </div>
          <div className="md:col-span-2">
            <Button onClick={addProvider} size="sm">
              <Plus className="mr-1.5 h-4 w-4" /> Add provider
            </Button>
          </div>
        </div>
      </Panel>

      <Panel
        title="Agent seats"
        description="One SIP account per agent. Each operator signs into their own seat in their own browser, so multiple agents can be on calls at the same time."
      >
        {config.agents.length === 0 ? (
          <EmptyState
            title="No agent seats"
            description="Create a seat per extension, e.g. 1001, 1002, 1003 on your PBX."
          />
        ) : (
          <ul className="divide-y divide-border">
            {config.agents.map((a) => {
              const provider = config.providers.find((p) => p.id === a.providerId);
              return (
                <li key={a.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{a.label}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {a.username}@{provider?.sipDomain ?? "—"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      onChange({ ...config, agents: config.agents.filter((x) => x.id !== a.id) })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-5 grid gap-4 border-t border-border pt-5 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="label-eyebrow">Provider</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={draftAgent.providerId}
              onChange={(e) => setDraftAgent({ ...draftAgent, providerId: e.target.value })}
            >
              <option value="">Select a provider…</option>
              {config.providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <Field
            label="Seat name"
            value={draftAgent.label}
            onChange={(v) => setDraftAgent({ ...draftAgent, label: v })}
            placeholder="Agent 1"
          />
          <Field
            label="SIP username / extension"
            value={draftAgent.username}
            onChange={(v) => setDraftAgent({ ...draftAgent, username: v })}
            placeholder="1001"
          />
          <Field
            label="Auth user (optional)"
            value={draftAgent.authUser ?? ""}
            onChange={(v) => setDraftAgent({ ...draftAgent, authUser: v })}
          />
          <Field
            label="Password"
            type="password"
            value={draftAgent.password}
            onChange={(v) => setDraftAgent({ ...draftAgent, password: v })}
          />
          <Field
            label="Caller display name (optional)"
            value={draftAgent.displayName ?? ""}
            onChange={(v) => setDraftAgent({ ...draftAgent, displayName: v })}
          />
          <div className="md:col-span-2">
            <Button onClick={addAgent} size="sm">
              <Plus className="mr-1.5 h-4 w-4" /> Add seat
            </Button>
          </div>
        </div>
      </Panel>

      <p className="text-xs text-muted-foreground">
        Provider and seat credentials are stored in this browser only until the Postgres backend is
        connected — then they move to encrypted server-side storage.
      </p>
    </div>
  );
}
