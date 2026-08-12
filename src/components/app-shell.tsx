import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import {
  Activity,
  PhoneCall,
  Users2,
  Mail,
  Globe2,
  SlidersHorizontal,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { signOutFn } from "@/lib/api.functions";
import { canSeeModule, ROLE_LABEL, type ModuleId } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { StatusDot } from "@/components/status-dot";

const NAV: { id: ModuleId; label: string; to: string; icon: typeof Activity }[] = [
  { id: "metrics", label: "Live Metrics", to: "/", icon: Activity },
  { id: "calls", label: "SilverCall Center", to: "/calls", icon: PhoneCall },
  { id: "leads", label: "SilverLeads CRM", to: "/leads", icon: Users2 },
  { id: "mailer", label: "SilverMailer", to: "/mailer", icon: Mail },
  { id: "host", label: "SilverHost", to: "/host", icon: Globe2 },
  { id: "settings", label: "Settings", to: "/settings", icon: SlidersHorizontal },
];

export function AppShell({
  title,
  eyebrow,
  actions,
  children,
}: {
  title: string;
  eyebrow: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { data, isLoading } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (isLoading || !data) return;
    if (data.setupRequired) void navigate({ to: "/setup" });
    else if (!data.user) void navigate({ to: "/login" });
  }, [data, isLoading, navigate]);

  const signOutMutation = useMutation({
    mutationFn: () => signOutFn(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["session"] });
      void navigate({ to: "/login" });
    },
  });

  const user = data?.user ?? null;

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="label-eyebrow">Authenticating…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex items-center gap-3 px-5 py-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/40 bg-primary/10">
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold leading-none">Silver Operations</p>
            <p className="label-eyebrow mt-1">self-hosted</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.filter((item) => canSeeModule(user, item.id)).map((item) => {
            const active =
              item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_0_var(--sidebar-primary)]"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <p className="truncate text-sm font-medium">{user.displayName}</p>
          <p className="label-eyebrow mt-1">{ROLE_LABEL[user.role]}</p>
          <button
            onClick={() => signOutMutation.mutate()}
            className="mt-3 inline-flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
            <div>
              <p className="label-eyebrow">{eyebrow}</p>
              <h1 className="mt-1 text-2xl font-semibold">{title}</h1>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden items-center gap-2 text-xs text-muted-foreground sm:inline-flex">
                <StatusDot state="ok" /> panel online
              </span>
              {actions}
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-border px-4 py-2 md:hidden">
            {NAV.filter((item) => canSeeModule(user, item.id)).map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="whitespace-nowrap rounded-md px-3 py-1.5 text-xs text-muted-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="px-6 py-6">{children}</main>
      </div>
    </div>
  );
}