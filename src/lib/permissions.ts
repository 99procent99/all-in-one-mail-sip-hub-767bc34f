// Client-safe permission model. No server imports here.

export const MODULES = [
  { id: "metrics", label: "Live Metrics", path: "/" },
  { id: "calls", label: "SilverCall Center", path: "/calls" },
  { id: "leads", label: "SilverLeads CRM", path: "/leads" },
  { id: "mailer", label: "SilverMailer", path: "/mailer" },
  { id: "host", label: "SilverHost", path: "/host" },
  { id: "settings", label: "Settings", path: "/settings" },
] as const;

export type ModuleId = (typeof MODULES)[number]["id"];

export const CAPABILITIES = [
  { id: "metrics.view", module: "metrics", label: "View live metrics" },
  { id: "calls.view", module: "calls", label: "View call operations" },
  { id: "calls.dial", module: "calls", label: "Place outbound calls" },
  { id: "calls.manage", module: "calls", label: "Manage campaigns & queues" },
  { id: "leads.view", module: "leads", label: "View leads" },
  { id: "leads.edit", module: "leads", label: "Create & edit leads" },
  { id: "leads.import", module: "leads", label: "Import lead batches" },
  { id: "leads.export", module: "leads", label: "Export lead data" },
  { id: "mailer.view", module: "mailer", label: "View mail operations" },
  { id: "mailer.send", module: "mailer", label: "Send mail campaigns" },
  { id: "mailer.manage", module: "mailer", label: "Manage mailboxes & domains" },
  { id: "host.view", module: "host", label: "View hosted sites & domains" },
  { id: "host.manage", module: "host", label: "Manage domains & DNS" },
  { id: "settings.view", module: "settings", label: "View settings" },
  { id: "settings.integrations", module: "settings", label: "Manage integrations" },
  { id: "settings.users", module: "settings", label: "Manage users & permissions" },
  { id: "audit.view", module: "settings", label: "View audit log" },
] as const;

export type Capability = (typeof CAPABILITIES)[number]["id"];

export const ROLES = ["owner", "admin", "operator", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Administrator",
  operator: "Operator",
  viewer: "Viewer",
};

const ALL: Capability[] = CAPABILITIES.map((c) => c.id);

export const ROLE_DEFAULTS: Record<Role, Capability[]> = {
  owner: ALL,
  admin: ALL,
  operator: [
    "metrics.view",
    "calls.view",
    "calls.dial",
    "leads.view",
    "leads.edit",
    "mailer.view",
    "host.view",
  ],
  viewer: ["metrics.view", "calls.view", "leads.view", "mailer.view", "host.view"],
};

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  status: "active" | "disabled" | "invited";
  capabilities: Capability[];
};

export function can(user: SessionUser | null, capability: Capability): boolean {
  if (!user || user.status !== "active") return false;
  if (user.role === "owner") return true;
  return user.capabilities.includes(capability);
}

export function canSeeModule(user: SessionUser | null, moduleId: ModuleId): boolean {
  if (!user) return false;
  if (user.role === "owner") return true;
  return CAPABILITIES.filter((c) => c.module === moduleId).some((c) =>
    user.capabilities.includes(c.id),
  );
}