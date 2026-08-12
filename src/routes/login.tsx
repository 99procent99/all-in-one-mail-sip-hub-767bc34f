import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInFn } from "@/lib/api.functions";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — Silver Operations" },
      {
        name: "description",
        content: "Sign in to the self-hosted Silver Operations control panel.",
      },
      { property: "og:title", content: "Sign in — Silver Operations" },
      { property: "og:description", content: "Self-hosted call, CRM, mail and host operations." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (data?.setupRequired) void navigate({ to: "/setup" });
    else if (data?.user) void navigate({ to: "/" });
  }, [data, navigate]);

  const mutation = useMutation({
    mutationFn: () => signInFn({ data: { email, password } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["session"] });
      void navigate({ to: "/" });
    },
  });

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="panel w-full max-w-sm p-7">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/40 bg-primary/10">
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold leading-none">Silver Operations</p>
            <p className="label-eyebrow mt-1">operator sign in</p>
          </div>
        </div>

        <form
          className="mt-7 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {mutation.isError && (
            <p className="text-sm text-danger">
              {(mutation.error as Error).message.replace(/^Error:\s*/, "")}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className="mt-6 text-xs text-muted-foreground">
          Sessions are encrypted server-side. Provider credentials are never sent to the browser.
        </p>
      </div>
    </div>
  );
}