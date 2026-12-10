// @vitest-environment node
import { describe, expect, it } from "vitest";
import { deploymentFromEnv, hostAllowed } from "./deployment";

const code = (env: Record<string, string>): string => {
  try {
    return deploymentFromEnv(env).mode;
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
};
const PROD = { SIX2FIT_PRODUCTION_MODE: "true", SIX2FIT_ZOHO_ENVIRONMENT: "production", SIX2FIT_ONBOARDING_STORE: "crm", SIX2FIT_ONBOARDING_HOST: "onboarding.6tofit.com" };
const req = (host: string) => new Request(`https://${host}/api/onboarding/submit`, { method: "POST" });

describe("deployment mode (B2)", () => {
  it("exactly one mode", () => {
    expect(code({})).toBe("DEPLOYMENT_MODE_INVALID");
    expect(code({ SIX2FIT_STAGING_MODE: "true", SIX2FIT_PRODUCTION_MODE: "true" })).toBe("DEPLOYMENT_MODE_INVALID");
    expect(code({ SIX2FIT_STAGING_MODE: "true", SIX2FIT_ZOHO_ENVIRONMENT: "sandbox" })).toBe("staging");
    expect(code(PROD)).toBe("production");
  });

  it("Staging can never run against the Production CRM", () => {
    expect(code({ SIX2FIT_STAGING_MODE: "true", SIX2FIT_ZOHO_ENVIRONMENT: "production" })).toBe("STAGING_WITH_PRODUCTION_CRM");
  });

  it("Production is fail-closed: Production CRM, crm store, explicit non-staging host, no hand-off, no legacy secret", () => {
    expect(code({ ...PROD, SIX2FIT_ZOHO_ENVIRONMENT: "sandbox" })).toBe("PRODUCTION_REQUIRES_PRODUCTION_CRM");
    expect(code({ ...PROD, SIX2FIT_ZOHO_ENVIRONMENT: "" })).toBe("PRODUCTION_REQUIRES_PRODUCTION_CRM");
    expect(code({ ...PROD, SIX2FIT_ONBOARDING_STORE: "file" })).toBe("PRODUCTION_REQUIRES_CRM_STORE");
    expect(code({ ...PROD, SIX2FIT_ONBOARDING_STORE: "" })).toBe("PRODUCTION_REQUIRES_CRM_STORE");
    for (const h of ["", "onboarding-staging.6tofit.com", "localhost", "https://onboarding.6tofit.com", "onboarding.6tofit.com/x"]) {
      expect(code({ ...PROD, SIX2FIT_ONBOARDING_HOST: h }), h).toBe("PRODUCTION_HOST_INVALID");
    }
    expect(code({ ...PROD, SIX2FIT_ACCEPT_CONSULT_HANDOFF: "true" })).toBe("PRODUCTION_CONSULT_HANDOFF_REFUSED");
    expect(code({ ...PROD, SIX2FIT_STAGING_TOKEN_SECRET: "x".repeat(40) })).toBe("PRODUCTION_LEGACY_SECRET_PRESENT");
  });

  it("host guard: Production answers only on its exact host; Staging only on an onboarding-staging host", () => {
    expect(hostAllowed(req("onboarding.6tofit.com"), PROD)).toEqual({ ok: true, mode: "production" });
    expect(hostAllowed(req("ONBOARDING.6tofit.com"), PROD).ok).toBe(true);
    expect(hostAllowed(req("onboarding-staging.6tofit.com"), PROD).ok).toBe(false);
    expect(hostAllowed(req("evil.onboarding.6tofit.com.example"), PROD).ok).toBe(false);
    const stg = { SIX2FIT_STAGING_MODE: "true", SIX2FIT_ZOHO_ENVIRONMENT: "sandbox" };
    expect(hostAllowed(req("onboarding-staging.6tofit.com"), stg)).toEqual({ ok: true, mode: "staging" });
    expect(hostAllowed(req("onboarding.6tofit.com"), stg).ok).toBe(false);
    expect(hostAllowed(req("onboarding-staging.6tofit.com"), { ...stg, SIX2FIT_ONBOARDING_HOST: "onboarding-staging.6tofit.com" }).ok).toBe(true);
    expect(hostAllowed(req("x-onboarding-staging.example"), { ...stg, SIX2FIT_ONBOARDING_HOST: "onboarding-staging.6tofit.com" }).ok).toBe(false);
    // A Production configuration that does not validate falls back to the Staging rule: the Production host is refused.
    expect(hostAllowed(req("onboarding.6tofit.com"), { ...PROD, SIX2FIT_ZOHO_ENVIRONMENT: "sandbox" }).ok).toBe(false);
  });
});
