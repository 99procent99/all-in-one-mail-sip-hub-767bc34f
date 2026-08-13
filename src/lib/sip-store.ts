// Browser-local SIP configuration store.
// Temporary home for provider/agent seats until the Postgres backend is wired up.
// Nothing here is read during SSR — always access it from an effect or handler.

export type SipProvider = {
  id: string;
  label: string;
  /** Secure SIP-over-WebSocket URL of your PBX / provider, e.g. wss://pbx.example.com:8089/ws */
  wsServer: string;
  /** SIP realm / domain used in the AOR, e.g. pbx.example.com */
  sipDomain: string;
  /** Comma separated STUN/TURN URLs */
  stunServers: string;
  turnUrl?: string;
  turnUsername?: string;
  turnPassword?: string;
};

export type SipAgent = {
  id: string;
  providerId: string;
  label: string;
  /** SIP username / extension */
  username: string;
  authUser?: string;
  password: string;
  displayName?: string;
};

export type SipConfig = { providers: SipProvider[]; agents: SipAgent[] };

const KEY = "silverops.sip.v1";
const SEAT_KEY = "silverops.sip.seat";

export const emptyConfig: SipConfig = { providers: [], agents: [] };

export function loadSipConfig(): SipConfig {
  if (typeof window === "undefined") return emptyConfig;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptyConfig;
    const parsed = JSON.parse(raw) as Partial<SipConfig>;
    return { providers: parsed.providers ?? [], agents: parsed.agents ?? [] };
  } catch {
    return emptyConfig;
  }
}

export function saveSipConfig(config: SipConfig): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(config));
}

/** Which seat this browser/agent is signed into. Each operator uses their own seat. */
export function loadSeat(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(SEAT_KEY);
}

export function saveSeat(agentId: string | null): void {
  if (typeof window === "undefined") return;
  if (agentId) window.localStorage.setItem(SEAT_KEY, agentId);
  else window.localStorage.removeItem(SEAT_KEY);
}

export function newId(): string {
  return crypto.randomUUID();
}

export function iceServers(provider: SipProvider): RTCIceServer[] {
  const list: RTCIceServer[] = provider.stunServers
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((urls) => ({ urls }));
  if (provider.turnUrl) {
    list.push({
      urls: provider.turnUrl,
      username: provider.turnUsername ?? "",
      credential: provider.turnPassword ?? "",
    });
  }
  return list;
}
