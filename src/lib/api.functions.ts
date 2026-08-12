import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  getSessionUser,
  signIn,
  signOut,
  bootstrapOwner,
  needsBootstrap,
} from "./auth.server";
import {
  listAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  listAudit,
} from "./admin.server";
import {
  listIntegrations,
  saveIntegration,
  deleteIntegration,
  testIntegration,
  generateDkim,
} from "./integrations.server";
import { getSystemStatus } from "./status.server";
import { ROLES, CAPABILITIES } from "./permissions";

const roleSchema = z.enum(ROLES);
const capabilitySchema = z.enum(
  CAPABILITIES.map((c) => c.id) as [string, ...string[]],
);
const kindSchema = z.enum(["sip", "smtp", "imap", "mail_domain", "dns"]);

export const fetchSession = createServerFn({ method: "GET" }).handler(async () => {
  const user = await getSessionUser();
  let setupRequired = true;
  try {
    setupRequired = await needsBootstrap();
  } catch {
    // No database reachable yet — first-run setup must be completed.
    setupRequired = true;
  }
  return { user, setupRequired };
});

export const fetchSystemStatus = createServerFn({ method: "GET" }).handler(async () =>
  getSystemStatus(),
);

export const signInFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ email: z.string().email(), password: z.string().min(1) }).parse(d),
  )
  .handler(async ({ data }) => signIn(data.email, data.password));

export const signOutFn = createServerFn({ method: "POST" }).handler(async () => {
  await signOut();
  return { ok: true } as const;
});

export const bootstrapFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        email: z.string().email(),
        password: z.string().min(10),
        displayName: z.string().min(1).max(120),
      })
      .parse(d),
  )
  .handler(async ({ data }) => bootstrapOwner(data));

export const fetchAccounts = createServerFn({ method: "GET" }).handler(async () =>
  listAccounts(),
);

export const createAccountFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        email: z.string().email(),
        displayName: z.string().min(1).max(120),
        role: roleSchema,
        password: z.string().min(10),
        capabilities: z.array(capabilitySchema).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => createAccount(data as never));

export const updateAccountFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        displayName: z.string().min(1).max(120).optional(),
        role: roleSchema.optional(),
        status: z.enum(["active", "disabled"]).optional(),
        capabilities: z.array(capabilitySchema).optional(),
        password: z.string().min(10).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => updateAccount(data as never));

export const deleteAccountFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => deleteAccount(data.id));

export const fetchAudit = createServerFn({ method: "GET" }).handler(async () => listAudit(60));

export const fetchIntegrations = createServerFn({ method: "GET" }).handler(async () =>
  listIntegrations(),
);

export const saveIntegrationFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        kind: kindSchema,
        label: z.string().min(1).max(120),
        config: z.record(z.string().max(500)),
        secrets: z.record(z.string().max(8000)).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => saveIntegration(data as never));

export const deleteIntegrationFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => deleteIntegration(data.id));

export const testIntegrationFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => testIntegration(data.id));

export const generateDkimFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => generateDkim(data));