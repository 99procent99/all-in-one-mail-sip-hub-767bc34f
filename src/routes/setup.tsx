import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Database, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bootstrapFn, fetchSystemStatus } from "@/lib/api.functions";
import { useSession } from "@/hooks/use-session";
import { StatusPill } from "@/components/status-dot";

export const Route = createFileRoute("/setup")({
  head: () => ({
    meta: [
      { title: "First-run setup — Silver Operations" },
      {
        name: "description",
        content: "Connect your Postgres database and create the first owner account.",
      },
      { property: "og:title", content: "First-run setup — Silver Operations" },
      { property: "og:description", content: "Bootstrap your self-hosted operations panel." },
    ],
  }),
  component: SetupPage,
});

function SetupPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const status = useQuery({ queryKey: ["status"], queryFn: () => fetchSystemStatus() });
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (session && !session.setupRequired && session.user) void navigate({ to: "/" });
  }, [session, navigate]);

  const mutation = useMutation({
    mutationFn: () => bootstrapFn({ data: { email, password, displayName } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      void navigate({ to: "/" });
    },
  });

  const db = status.data?.database;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg space-y-4">
        <div className="panel p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/40 bg-primary/10">
              <Database className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="font-display text-sm font-semibold leading-none">Database</p>
              <p className="label-eyebrow mt-1">step 1 — your own postgres</p>
            </div>
          </div>
          <div className="mt-4">
            {!db ? (
              <StatusPill state="idle">Checking…</StatusPill>
            ) : db.ok ? (
              <StatusPill state="ok">Connected — schema ready</StatusPill>
            ) : (
              <StatusPill state="danger">{db.detail}</StatusPill>
            )}
          </div>
          {db && !db.configured && (
            <p className="mt-3 text-sm text-muted-foreground">
              Set the <code className="font-mono text-xs">DATABASE_URL</code> secret to your
              Postgres connection string. Silver Operations creates and migrates its own tables on
              first connection.
            </p>
          )}
        </div>

        <div className="panel p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/40 bg-primary/10">
              <ShieldCheck className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="font-display text-sm font-semibold leading-none">Owner account</p>
              <p className="label-eyebrow mt-1">step 2 — first administrator</p>
            </div>
          </div>

          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="name">Display name</Label>
              <Input id="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">Minimum 10 characters.</p>
            </div>
            {mutation.isError && (
              <p className="text-sm text-danger">
                {(mutation.error as Error).message.replace(/^Error:\s*/, "")}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={mutation.isPending || !db?.ok}>
              {mutation.isPending ? "Creating…" : "Create owner account"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}