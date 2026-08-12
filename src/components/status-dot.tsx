import { cn } from "@/lib/utils";

export type StatusTone = "ok" | "warn" | "danger" | "idle" | "info";

const tone: Record<StatusTone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
  idle: "bg-idle",
  info: "bg-primary",
};

export function StatusDot({ state, className }: { state: StatusTone; className?: string }) {
  return (
    <span className={cn("relative inline-flex h-2 w-2", className)}>
      <span className={cn("absolute inset-0 rounded-full opacity-40 animate-ping", tone[state])} />
      <span className={cn("relative h-2 w-2 rounded-full", tone[state])} />
    </span>
  );
}

export function StatusPill({
  state,
  children,
}: {
  state: StatusTone;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2/60 px-2.5 py-1 text-xs font-medium">
      <StatusDot state={state} />
      {children}
    </span>
  );
}