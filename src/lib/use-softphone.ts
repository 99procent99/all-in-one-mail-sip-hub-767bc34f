import { useCallback, useEffect, useRef, useState } from "react";
import type { Inviter, Invitation, Session, UserAgent, Registerer } from "sip.js";
import { iceServers, type SipAgent, type SipProvider } from "./sip-store";

export type PhoneStatus = "offline" | "connecting" | "registered" | "failed";
export type CallState =
  | { kind: "idle" }
  | { kind: "incoming"; from: string }
  | { kind: "outgoing"; to: string }
  | { kind: "active"; peer: string; since: number }
  | { kind: "ending" };

type Sdh = { peerConnection?: RTCPeerConnection | undefined };

export function useSoftphone() {
  const [status, setStatus] = useState<PhoneStatus>("offline");
  const [error, setError] = useState<string | null>(null);
  const [call, setCall] = useState<CallState>({ kind: "idle" });
  const [muted, setMuted] = useState(false);
  const [log, setLog] = useState<{ at: number; text: string }[]>([]);

  const uaRef = useRef<UserAgent | null>(null);
  const registererRef = useRef<Registerer | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const push = useCallback((text: string) => {
    setLog((prev) => [{ at: Date.now(), text }, ...prev].slice(0, 40));
  }, []);

  const ensureAudio = useCallback(() => {
    if (audioRef.current) return audioRef.current;
    const el = document.createElement("audio");
    el.autoplay = true;
    el.style.display = "none";
    document.body.appendChild(el);
    audioRef.current = el;
    return el;
  }, []);

  const attachMedia = useCallback(
    (session: Session) => {
      const pc = (session.sessionDescriptionHandler as Sdh | undefined)?.peerConnection;
      if (!pc) return;
      const stream = new MediaStream();
      pc.getReceivers().forEach((r) => {
        if (r.track) stream.addTrack(r.track);
      });
      const el = ensureAudio();
      el.srcObject = stream;
      void el.play().catch(() => undefined);
    },
    [ensureAudio],
  );

  const wireSession = useCallback(
    async (session: Session, peer: string) => {
      const { SessionState } = await import("sip.js");
      sessionRef.current = session;
      session.stateChange.addListener((state) => {
        if (state === SessionState.Established) {
          attachMedia(session);
          setMuted(false);
          setCall({ kind: "active", peer, since: Date.now() });
          push(`Call connected with ${peer}`);
        }
        if (state === SessionState.Terminated) {
          sessionRef.current = null;
          setCall({ kind: "idle" });
          push(`Call with ${peer} ended`);
          if (audioRef.current) audioRef.current.srcObject = null;
        }
      });
    },
    [attachMedia, push],
  );

  const disconnect = useCallback(async () => {
    try {
      await registererRef.current?.unregister();
    } catch {
      /* ignore */
    }
    try {
      await uaRef.current?.stop();
    } catch {
      /* ignore */
    }
    registererRef.current = null;
    uaRef.current = null;
    sessionRef.current = null;
    setCall({ kind: "idle" });
    setStatus("offline");
  }, []);

  const connect = useCallback(
    async (agent: SipAgent, provider: SipProvider) => {
      setError(null);
      setStatus("connecting");
      await disconnect();
      try {
        const { UserAgent, Registerer, RegistererState } = await import("sip.js");
        const uri = UserAgent.makeURI(`sip:${agent.username}@${provider.sipDomain}`);
        if (!uri) throw new Error("Invalid SIP address — check the username and domain.");

        const ua = new UserAgent({
          uri,
          authorizationUsername: agent.authUser || agent.username,
          authorizationPassword: agent.password,
          displayName: agent.displayName || agent.label,
          transportOptions: { server: provider.wsServer },
          sessionDescriptionHandlerFactoryOptions: {
            iceGatheringTimeout: 3000,
            peerConnectionConfiguration: { iceServers: iceServers(provider) },
          },
          delegate: {
            onInvite: (invitation: Invitation) => {
              if (sessionRef.current) {
                void invitation.reject({ statusCode: 486 });
                return;
              }
              const from = invitation.remoteIdentity.uri.user ?? "unknown";
              setCall({ kind: "incoming", from });
              push(`Incoming call from ${from}`);
              void wireSession(invitation, from);
            },
          },
        });
        uaRef.current = ua;
        await ua.start();

        const registerer = new Registerer(ua, { expires: 300 });
        registererRef.current = registerer;
        registerer.stateChange.addListener((state) => {
          if (state === RegistererState.Registered) {
            setStatus("registered");
            push(`Registered as ${agent.username}@${provider.sipDomain}`);
          }
          if (state === RegistererState.Unregistered) setStatus("offline");
        });
        await registerer.register({
          requestDelegate: {
            onReject: (response) => {
              setStatus("failed");
              setError(`Registration rejected (${response.message.statusCode}).`);
            },
          },
        });
      } catch (err) {
        setStatus("failed");
        setError(err instanceof Error ? err.message : "Could not reach the SIP provider.");
        push("Registration failed");
      }
    },
    [disconnect, push, wireSession],
  );

  const dial = useCallback(
    async (target: string, provider: SipProvider) => {
      const ua = uaRef.current;
      if (!ua || status !== "registered") {
        setError("Register a seat before dialling.");
        return;
      }
      if (sessionRef.current) return;
      const clean = target.trim().replace(/\s+/g, "");
      if (!clean) return;
      const { UserAgent, Inviter } = await import("sip.js");
      const uri = UserAgent.makeURI(
        clean.startsWith("sip:") ? clean : `sip:${clean}@${provider.sipDomain}`,
      );
      if (!uri) {
        setError("Invalid number or SIP address.");
        return;
      }
      // Ask for the microphone up front so the browser prompt is not mid-call.
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const inviter: Inviter = new Inviter(ua, uri, {
        sessionDescriptionHandlerOptions: { constraints: { audio: true, video: false } },
      });
      setCall({ kind: "outgoing", to: clean });
      push(`Dialling ${clean}`);
      await wireSession(inviter, clean);
      try {
        await inviter.invite();
      } catch (err) {
        sessionRef.current = null;
        setCall({ kind: "idle" });
        setError(err instanceof Error ? err.message : "Call failed.");
      }
    },
    [push, status, wireSession],
  );

  const answer = useCallback(async () => {
    const session = sessionRef.current as Invitation | null;
    if (!session) return;
    await session.accept({
      sessionDescriptionHandlerOptions: { constraints: { audio: true, video: false } },
    });
  }, []);

  const hangup = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    const { SessionState } = await import("sip.js");
    setCall({ kind: "ending" });
    try {
      if (session.state === SessionState.Initial || session.state === SessionState.Establishing) {
        if ("reject" in session && typeof session.reject === "function")
          await (session as Invitation).reject();
        else await (session as Inviter).cancel();
      } else if (session.state === SessionState.Established) {
        await session.bye();
      }
    } catch {
      /* ignore */
    }
    sessionRef.current = null;
    setCall({ kind: "idle" });
  }, []);

  const toggleMute = useCallback(() => {
    const pc = (sessionRef.current?.sessionDescriptionHandler as Sdh | undefined)?.peerConnection;
    if (!pc) return;
    const next = !muted;
    pc.getSenders().forEach((s) => {
      if (s.track && s.track.kind === "audio") s.track.enabled = !next;
    });
    setMuted(next);
  }, [muted]);

  const sendDtmf = useCallback((tone: string) => {
    const session = sessionRef.current;
    if (!session) return;
    void session.info({
      requestOptions: {
        body: {
          contentDisposition: "render",
          contentType: "application/dtmf-relay",
          content: `Signal=${tone}\r\nDuration=100`,
        },
      },
    });
  }, []);

  useEffect(() => {
    return () => {
      void disconnect();
      audioRef.current?.remove();
      audioRef.current = null;
    };
  }, [disconnect]);

  return { status, error, call, muted, log, connect, disconnect, dial, answer, hangup, toggleMute, sendDtmf };
}
