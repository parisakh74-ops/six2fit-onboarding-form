// @vitest-environment node
import { describe, expect, it } from "vitest";
import { LIVE_NOTION_DATABASE_IDS, loadNotionConfig } from "./config";

const LIVE_DB = "1d4d73e99527802d920bd7f8da0a37bd";
const LIVE_DS = "1d4d73e9952781f7a40f000bb78ae018";
const TEST_DB = "6067e223e3c048e68dbdcf0119cbb3a7";
const TOKEN = "ntn_S2F_TEST_TOKEN_NOT_REAL_0000000000";

const code = (env: Record<string, string>): string => {
  try {
    loadNotionConfig(env);
    return "OK";
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
};

describe("Notion target is tied to the CRM environment (B2)", () => {
  it("the live ids are exactly the live onboarding database and its data source", () => {
    expect(LIVE_NOTION_DATABASE_IDS).toEqual([LIVE_DB, LIVE_DS]);
  });

  it("test target: Sandbox CRM + test database only", () => {
    const base = { SIX2FIT_NOTION_TARGET: "test", SIX2FIT_NOTION_TOKEN: TOKEN, SIX2FIT_ZOHO_ENVIRONMENT: "sandbox" };
    expect(code({ ...base, SIX2FIT_NOTION_DATABASE_ID: TEST_DB })).toBe("OK");
    expect(code({ ...base, SIX2FIT_NOTION_DATABASE_ID: LIVE_DB })).toBe("NOTION_LIVE_DATABASE_REFUSED");
    expect(code({ ...base, SIX2FIT_NOTION_DATABASE_ID: LIVE_DS })).toBe("NOTION_LIVE_DATABASE_REFUSED");
    expect(code({ ...base, SIX2FIT_NOTION_DATABASE_ID: "1d4d73e9-9527-802d-920b-d7f8da0a37bd" })).toBe("NOTION_LIVE_DATABASE_REFUSED");
    // Production must never write the test copy.
    expect(code({ ...base, SIX2FIT_ZOHO_ENVIRONMENT: "production", SIX2FIT_NOTION_DATABASE_ID: TEST_DB })).toBe("NOTION_TEST_TARGET_IN_PRODUCTION");
  });

  it("live target: only Production CRM, only the exact live database, only with the second confirmation", () => {
    const base = { SIX2FIT_NOTION_TARGET: "live", SIX2FIT_NOTION_TOKEN: TOKEN, SIX2FIT_ZOHO_ENVIRONMENT: "production", SIX2FIT_NOTION_DATABASE_ID: LIVE_DB };
    expect(code({ ...base, SIX2FIT_NOTION_LIVE_CONFIRM: LIVE_DB })).toBe("OK");
    expect(code({ ...base, SIX2FIT_NOTION_LIVE_CONFIRM: "1d4d73e9-9527-802d-920b-d7f8da0a37bd" })).toBe("OK");
    expect(code(base)).toBe("NOTION_LIVE_NOT_CONFIRMED");
    expect(code({ ...base, SIX2FIT_NOTION_LIVE_CONFIRM: TEST_DB })).toBe("NOTION_LIVE_NOT_CONFIRMED");
    expect(code({ ...base, SIX2FIT_NOTION_DATABASE_ID: TEST_DB, SIX2FIT_NOTION_LIVE_CONFIRM: TEST_DB })).toBe("NOTION_LIVE_DATABASE_MISMATCH");
    expect(code({ ...base, SIX2FIT_NOTION_DATABASE_ID: LIVE_DS, SIX2FIT_NOTION_LIVE_CONFIRM: LIVE_DS })).toBe("NOTION_LIVE_DATABASE_MISMATCH");
    // Staging (Sandbox CRM) or an unset environment can never reach the live database, even fully confirmed.
    for (const envName of ["sandbox", "", "Production-like", "prod"]) {
      expect(code({ ...base, SIX2FIT_ZOHO_ENVIRONMENT: envName, SIX2FIT_NOTION_LIVE_CONFIRM: LIVE_DB })).toBe("NOTION_LIVE_TARGET_OUTSIDE_PRODUCTION");
    }
  });

  it("an absent or unknown target is refused", () => {
    for (const t of ["", "prod", "production", "LIVE ", "testing"]) {
      const c = code({ SIX2FIT_NOTION_TARGET: t, SIX2FIT_NOTION_TOKEN: TOKEN, SIX2FIT_ZOHO_ENVIRONMENT: "production", SIX2FIT_NOTION_DATABASE_ID: LIVE_DB, SIX2FIT_NOTION_LIVE_CONFIRM: LIVE_DB });
      expect(c, t).toBe(t.trim().toLowerCase() === "live" ? "OK" : "NOTION_TARGET_INVALID");
    }
  });
});
