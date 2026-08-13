import { useEffect, useMemo, useState } from "react";
import { Panel } from "@/components/section";
import { StatusPill } from "@/components/status-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Phone, PhoneOff, Mic, MicOff, PhoneIncoming } from "lucide-react";
import { useSoftphone } from "@/lib/use-softphone";
import { loadSeat, saveSeat, type SipConfig } from "@/lib/sip-store";

const DTMF = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

function Timer({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <span className="font-mono">
      {String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}

export function Softphone({ config }: { config: SipConfig }) {
  const [seatId, setSeatId] = useState<string>("");
  const [number, setNumber] = useState("");
  const phone = useSoftphone();

  useEffect(() => {
    const stored = loadSeat();
    if (stored && config.agents.some((a) => a.id === stored)) setSeatId(stored);
  }, [config.agents]);

  const agent = useMemo(() => config.agents.find((a) => a.id === seatId), [config.agents, seatId]);
  const provider = useMemo(
    () => config.providers.find((p) => p.id === agent?.providerId),
    [config.providers, agent],
  );

  const onCall = phone.call.kind !== "idle";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Panel
        title="Softphone"
        description="Browser calling over WebRTC. Each agent registers their own seat, so several operators can talk at once."
        actions={
          <StatusPill
            state={
              phone.status === "registered" ? "ok" : phone.status === "failed" ? "danger" : "warn"
            }
          >
            {phone.status === "registered"
              ? `Registered · ${agent?.username ?? ""}`
              : phone.status === "connecting"
                ? "Registering…"
                : phone.status === "failed"
                  ? "Registration failed"
                  : "Offline"}
          </StatusPill>
        }
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label className="label-eyebrow">Agent seat</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={seatId}
              disabled={phone.status === "registered" || onCall}
              onChange={(e) => {
                setSeatId(e.target.value);
                saveSeat(e.target.value || null);
              }}
            >
              <option value="">Select your seat…</option>
              {config.agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} ({a.username})
                </option>
              ))}
            </select>
          </div>
          {phone.status === "registered" ? (
            <Button variant="secondary" onClick={() => void phone.disconnect()} disabled={onCall}>
              Go offline
            </Button>
          ) : (
            <Button
              disabled={!agent || !provider || phone.status === "connecting"}
              onClick={() => agent && provider && void phone.connect(agent, provider)}
            >
              Register seat
            </Button>
          )}
        </div>

        {phone.error && <p className="mt-3 text-sm text-destructive">{phone.error}</p>}

        <div className="mt-6 space-y-4 border-t border-border pt-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1 space-y-1.5">
              <Label className="label-eyebrow">Number or SIP address</Label>
              <Input
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="+3120000000 or sip:1002@pbx.example.com"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && provider) void phone.dial(number, provider);
                }}
              />
            </div>
            {phone.call.kind === "incoming" ? (
              <Button onClick={() => void phone.answer()}>
                <PhoneIncoming className="mr-1.5 h-4 w-4" /> Answer {phone.call.from}
              </Button>
            ) : (
              <Button
                disabled={phone.status !== "registered" || onCall || !number.trim()}
                onClick={() => provider && void phone.dial(number, provider)}
              >
                <Phone className="mr-1.5 h-4 w-4" /> Call
              </Button>
            )}
            <Button variant="destructive" disabled={!onCall} onClick={() => void phone.hangup()}>
              <PhoneOff className="mr-1.5 h-4 w-4" /> Hang up
            </Button>
            <Button variant="secondary" disabled={phone.call.kind !== "active"} onClick={phone.toggleMute}>
              {phone.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
          </div>

          <div className="rounded-md border border-border bg-secondary/40 px-4 py-3 text-sm">
            {phone.call.kind === "idle" && (
              <span className="text-muted-foreground">No active call.</span>
            )}
            {phone.call.kind === "outgoing" && <span>Calling {phone.call.to}…</span>}
            {phone.call.kind === "incoming" && <span>Incoming call from {phone.call.from}</span>}
            {phone.call.kind === "ending" && <span>Ending call…</span>}
            {phone.call.kind === "active" && (
              <span>
                In call with {phone.call.peer} · <Timer since={phone.call.since} />
                {phone.muted ? " · muted" : ""}
              </span>
            )}
          </div>

          <div className="grid max-w-64 grid-cols-3 gap-2">
            {DTMF.map((tone) => (
              <Button
                key={tone}
                variant="outline"
                size="sm"
                disabled={phone.call.kind !== "active"}
                onClick={() => phone.sendDtmf(tone)}
              >
                {tone}
              </Button>
            ))}
          </div>
        </div>
      </Panel>

      <Panel title="Session log" description="Local signalling events for this seat.">
        {phone.log.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {phone.log.map((entry) => (
              <li key={entry.at + entry.text} className="text-muted-foreground">
                <span className="font-mono">
                  {new Date(entry.at).toLocaleTimeString([], { hour12: false })}
                </span>{" "}
                {entry.text}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
