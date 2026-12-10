import { StoreError } from "./errors";

/**
 * Deployment mode (release plan B2). Exactly one of `SIX2FIT_STAGING_MODE=true` or `SIX2FIT_PRODUCTION_MODE=true`.
 *
 * Production mode is fail-closed and tied to the other environment pins:
 *  - the CRM environment must be `production` and the store must be `crm` (no local-file store in Production);
 *  - the public host is explicit (`SIX2FIT_ONBOARDING_HOST`, exact hostname, never a staging name) and the form endpoints answer
 *    only on that host;
 *  - the Consultation hand-off and the legacy shared Staging secret are refused (B10: the variable must be absent).
 * Staging mode can never run against the Production CRM. Turning Production mode on is a PM-approved (Class 3) deployment step.
 */
export type Deployment = { mode: "staging" | "production"; host: string | null };

const bad = (code: string): StoreError => new StoreError("NOT_CONFIGURED", "deployment: invalid configuration", code);
const HOSTNAME = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function deploymentFromEnv(env: Record<string, string | undefined>): Deployment {
  const get = (k: string) => (env[k] ?? "").trim();
  const staging = get("SIX2FIT_STAGING_MODE") === "true";
  const production = get("SIX2FIT_PRODUCTION_MODE") === "true";
  if (staging === production) throw bad("DEPLOYMENT_MODE_INVALID");
  const crmProduction = get("SIX2FIT_ZOHO_ENVIRONMENT").toLowerCase() === "production";
  const hostRaw = get("SIX2FIT_ONBOARDING_HOST").toLowerCase();
  if (staging) {
    if (crmProduction) throw bad("STAGING_WITH_PRODUCTION_CRM");
    if (hostRaw && !HOSTNAME.test(hostRaw)) throw bad("HOST_INVALID");
    return { mode: "staging", host: hostRaw || null };
  }
  if (!crmProduction) throw bad("PRODUCTION_REQUIRES_PRODUCTION_CRM");
  if (get("SIX2FIT_ONBOARDING_STORE").toLowerCase() !== "crm") throw bad("PRODUCTION_REQUIRES_CRM_STORE");
  if (!HOSTNAME.test(hostRaw) || hostRaw.includes("staging")) throw bad("PRODUCTION_HOST_INVALID");
  if (get("SIX2FIT_ACCEPT_CONSULT_HANDOFF") === "true") throw bad("PRODUCTION_CONSULT_HANDOFF_REFUSED");
  if (get("SIX2FIT_STAGING_TOKEN_SECRET") !== "") throw bad("PRODUCTION_LEGACY_SECRET_PRESENT");
  return { mode: "production", host: hostRaw };
}

/**
 * Host guard of the public form endpoints. Production: exactly the configured host. Otherwise (Staging, or a configuration that
 * does not validate) only an `onboarding-staging` host, and the configured staging host when one is set.
 */
export function hostAllowed(request: Request, env: Record<string, string | undefined>): { ok: boolean; mode: "staging" | "production" } {
  const hostname = new URL(request.url).hostname.toLowerCase();
  let d: Deployment | null = null;
  try {
    d = deploymentFromEnv(env);
  } catch {
    d = null;
  }
  if (d?.mode === "production") return { ok: hostname === d.host, mode: "production" };
  return { ok: hostname.includes("onboarding-staging") && (!d?.host || hostname === d.host), mode: "staging" };
}
