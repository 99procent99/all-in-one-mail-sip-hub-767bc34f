import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/section";
import { StatusPill } from "@/components/status-dot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  fetchAccounts,
  createAccountFn,
  updateAccountFn,
  deleteAccountFn,
} from "@/lib/api.functions";
import {
  CAPABILITIES,
  ROLES,
  ROLE_DEFAULTS,
  ROLE_LABEL,
  type Capability,
  type Role,
} from "@/lib/permissions";

export const Route = createFileRoute("/settings/users")({
  head: () => ({
    meta: [
      { title: "Users & permissions — Silver Operations" },
      {
        name: "description",
        content:
          "Create operator accounts and assign exactly which modules and capabilities each person can use.",
      },
      { property: "og:title", content: "Users & permissions — Silver Operations" },
      { property: "og:description", content: "Granular per-module operator permissions." },
    ],
  }),
  component: UsersPage,
});

function UsersPage() {
  const queryClient = useQueryClient();
  const accounts = useQuery({ queryKey: ["accounts"], queryFn: () => fetchAccounts() });
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({
    email: "",
    displayName: "",
    password: "",
    role: "operator" as Role,
  });
  const [editing, setEditing] = useState<string | null>(null);
  const [caps, setCaps] = useState<Capability[]>([]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["accounts"] });

  const create = useMutation({
    mutationFn: () =>
      createAccountFn({
        data: {
          email: draft.email,
          displayName: draft.displayName,
          password: draft.password,
          role: draft.role,
          capabilities: ROLE_DEFAULTS[draft.role],
        },
      }),
    onSuccess: async () => {
      setCreating(false);
      setDraft({ email: "", displayName: "", password: "", role: "operator" });
      await invalidate();
    },
  });

  const update = useMutation({
    mutationFn: (input: {
      id: string;
      role?: Role;
      status?: "active" | "disabled";
      capabilities?: Capability[];
    }) => updateAccountFn({ data: input }),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteAccountFn({ data: { id } }),
    onSuccess: invalidate,
  });

  const error = (create.error ?? update.error ?? remove.error) as Error | null;

  return (
    <AppShell
      eyebrow="identity & access"
      title="Users & permissions"
      actions={
        <div className="flex gap-2">
          <Link
            to="/settings"
            className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-secondary"
          >
            Integrations
          </Link>
          <Button size="sm" onClick={() => setCreating((v) => !v)}>
            {creating ? "Cancel" : "New account"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <p className="rounded-md border border-danger/40 bg-danger/10 px-4 py-2 text-sm text-danger">
            {error.message.replace(/^Error:\s*/, "")}
          </p>
        )}

        {creating && (
          <Panel title="Create account">
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                create.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="n-name">Display name</Label>
                <Input
                  id="n-name"
                  value={draft.displayName}
                  onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="n-email">Email</Label>
                <Input
                  id="n-email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="n-pass">Temporary password</Label>
                <Input
                  id="n-pass"
                  type="password"
                  minLength={10}
                  value={draft.password}
                  onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="n-role">Role</Label>
                <select
                  id="n-role"
                  className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}
                >
                  {ROLES.filter((r) => r !== "owner").map((r) => (
                    <option key={r} value={r} className="bg-surface">
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <Button type="submit" size="sm" disabled={create.isPending}>
                  {create.isPending ? "Creating…" : "Create account"}
                </Button>
              </div>
            </form>
          </Panel>
        )}

        <Panel
          title="Accounts"
          description="Roles set a sensible default. Capabilities can be tuned per person."
        >
          <ul className="divide-y divide-border">
            {(accounts.data ?? []).map((a) => (
              <li key={a.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{a.displayName}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{a.email}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Created {new Date(a.createdAt).toLocaleDateString()} · Last active{" "}
                      {a.lastActiveAt ? new Date(a.lastActiveAt).toLocaleString() : "never"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill state={a.status === "active" ? "ok" : "idle"}>
                      {a.status}
                    </StatusPill>
                    <select
                      className="h-8 rounded-md border border-input bg-transparent px-2 text-xs"
                      value={a.role}
                      onChange={(e) =>
                        update.mutate({
                          id: a.id,
                          role: e.target.value as Role,
                          capabilities: ROLE_DEFAULTS[e.target.value as Role],
                        })
                      }
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r} className="bg-surface">
                          {ROLE_LABEL[r]}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        update.mutate({
                          id: a.id,
                          status: a.status === "active" ? "disabled" : "active",
                        })
                      }
                    >
                      {a.status === "active" ? "Disable" : "Activate"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(editing === a.id ? null : a.id);
                        setCaps(a.capabilities);
                      }}
                    >
                      {editing === a.id ? "Close" : "Permissions"}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Delete account"
                      onClick={() => remove.mutate(a.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {editing === a.id && (
                  <div className="mt-4 rounded-md border border-border bg-surface-2/40 p-4">
                    <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                      {CAPABILITIES.map((c) => (
                        <label key={c.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={caps.includes(c.id)}
                            onCheckedChange={(v) =>
                              setCaps((prev) =>
                                v ? [...prev, c.id] : prev.filter((x) => x !== c.id),
                              )
                            }
                          />
                          <span className="text-muted-foreground">{c.label}</span>
                        </label>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      className="mt-4"
                      disabled={update.isPending}
                      onClick={() => update.mutate({ id: a.id, capabilities: caps })}
                    >
                      Save permissions
                    </Button>
                  </div>
                )}
              </li>
            ))}
            {accounts.data?.length === 0 && (
              <li className="py-4 text-sm text-muted-foreground">No accounts yet.</li>
            )}
          </ul>
        </Panel>
      </div>
    </AppShell>
  );
}