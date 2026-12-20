// @vitest-environment node
// D-3 launch-minimum controls: Deal guard (legacy link, remaining package, recent completion) and the counts-only daily report. MOCKS ONLY.
import { describe, expect, it } from "vitest";
import { SECRET } from "../fixtures";
import { buildDailyLinkReport } from "./daily-report";
import { createLinkIssuer } from "./issuer";
import { ExplicitProductMap } from "./product-map";
import { InMemoryIssuedLinkStore } from "./status";
import type { ContactView, CrmDealReader, DealView, IssuedLinkRecord, LinkSubmissionStatus, SubmissionStatusReader } from "./types";

const BASE = "https://onboarding-staging.6tofit.com";
const ORG = "850673613";
const DEAL = "6223361000127220003";
const CONTACT = "6223361000127220001";
const PRODUCT = "6223361000999000001";
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const DAY = 86_400_000;

function setup(deal: Partial<DealView> = {}, completedAt: string | null = null, guard: { windowDays: number } | null = { windowDays: 25 }) {
  const view: DealView = { id: DEAL, orgId: ORG, contactId: CONTACT, productId: PRODUCT, productName: "P", productRelatedTo: null, remainingPackage: 3, legacyLinkCleared: false, ...deal };
  const crm: CrmDealReader = {
    getDeal: async () => view,
    getContact: async (): Promise<ContactView> => ({ id: CONTACT, email: "x@example.invalid", phone: null, mobile: null }),
    hasPriorRequests: async () => false,
    latestCompletedRequestAt: async () => completedAt,
  };
  const links = new InMemoryIssuedLinkStore();
  const status: { state: LinkSubmissionStatus } = { state: "none" };
  const submissions: SubmissionStatusReader = { statusFor: async () => status.state };
  const issuer = createLinkIssuer({
    crm,
    products: new ExplicitProductMap({ [PRODUCT]: { scope: "Combo", entitlements: [] } }),
    links,
    submissions,
    isRevoked: async () => false,
    secret: SECRET,
    baseUrl: BASE,
    expectedOrgId: ORG,
    ttlSeconds: 14 * 86400,
    now: () => NOW,
    ...(guard ? { dealGuard: guard } : {}),
  });
  return { issuer, links, status };
}

describe("Deal guard", () => {
  it("is off by default: a legacy link does not block (today's behaviour)", async () => {
    const r = await setup({ persianFormLink: "https://forms.six2fit.com/?dealId=1" }, null, null).issuer.issue(DEAL);
    expect(r.ok).toBe(true);
  });

  it("2026-12-17: a legacy link (Persian or English) no longer blocks when the guard is on", async () => {
    expect((await setup({ persianFormLink: "https://forms.six2fit.com/?dealId=1" }).issuer.issue(DEAL)).ok).toBe(true);
    expect((await setup({ englishFormLink: "https://forms.six2fit.com/?x", legacyLinkCleared: false }).issuer.issue(DEAL)).ok).toBe(true);
  });

  it("a legacy link does not bypass the other guards", async () => {
    expect(await setup({ englishFormLink: "https://forms.six2fit.com/?x", remainingPackage: 0 }).issuer.issue(DEAL)).toMatchObject({ ok: false, error_code: "NO_REMAINING_PACKAGE" });
  });

  it("our own earlier link is not a legacy link (re-click works)", async () => {
    expect((await setup({ persianFormLink: `${BASE}/?token=abc` }).issuer.issue(DEAL)).ok).toBe(true);
  });

  it("refuses when no package remains (empty or <= 0)", async () => {
    expect(await setup({ remainingPackage: 0 }).issuer.issue(DEAL)).toMatchObject({ ok: false, error_code: "NO_REMAINING_PACKAGE" });
    expect(await setup({ remainingPackage: null }).issuer.issue(DEAL)).toMatchObject({ error_code: "NO_REMAINING_PACKAGE" });
  });

  it("2026-12-20: a Consultation Deal is exempt from the remaining-package guard only", async () => {
    for (const rp of [null, 0, -1]) {
      expect((await setup({ productRelatedTo: "Consultation", remainingPackage: rp }).issuer.issue(DEAL)).ok).toBe(true);
    }
    expect(await setup({ productRelatedTo: "Consultation", remainingPackage: -1 }, new Date(NOW - 2 * DAY).toISOString()).issuer.issue(DEAL)).toMatchObject({ error_code: "RECENT_COMPLETED_REQUEST" });
    expect(await setup({ productRelatedTo: "Combo", remainingPackage: 0 }).issuer.issue(DEAL)).toMatchObject({ error_code: "NO_REMAINING_PACKAGE" });
  });

  it("refuses when a Request was completed inside the window, allows it outside", async () => {
    expect(await setup({}, new Date(NOW - 10 * DAY).toISOString()).issuer.issue(DEAL)).toMatchObject({ ok: false, error_code: "RECENT_COMPLETED_REQUEST" });
    expect((await setup({}, new Date(NOW - 26 * DAY).toISOString()).issuer.issue(DEAL)).ok).toBe(true);
  });

  it("fails closed (503) when a guard fact was not read or the date is unparseable", async () => {
    expect(await setup({ remainingPackage: undefined } as unknown as Partial<DealView>).issuer.issue(DEAL)).toMatchObject({ ok: false, httpStatus: 503, error_code: "CRM_UNAVAILABLE" });
    expect(await setup({}, "not-a-date").issuer.issue(DEAL)).toMatchObject({ ok: false, httpStatus: 503 });
  });

  it("ALREADY_SUBMITTED still wins over the guard after a first link exists", async () => {
    const w = setup();
    expect((await w.issuer.issue(DEAL)).ok).toBe(true);
    w.status.state = "submitted";
    expect(await w.issuer.issue(DEAL)).toMatchObject({ ok: false, error_code: "ALREADY_SUBMITTED" });
  });

  it("the refusal writes nothing to the registry", async () => {
    const w = setup({ remainingPackage: 0 });
    await w.issuer.issue(DEAL);
    expect(w.links.count(DEAL)).toBe(0);
  });
});

describe("daily link report (counts only)", () => {
  const rec = (deal: string, iatDaysAgo: number, ttlDays: number): IssuedLinkRecord => ({ deal_id: deal, jti: `jti_${deal}_${iatDaysAgo}_abcdef`, scope: "Combo", entitlements: [], iat: Math.floor(NOW / 1000) - iatDaysAgo * 86400, exp: Math.floor(NOW / 1000) - iatDaysAgo * 86400 + ttlDays * 86400, product_id: PRODUCT, is_first_request: true });
  it("counts links and the state of each Deal's latest link, with no identifiers in the output", async () => {
    const data: Record<string, IssuedLinkRecord[]> = {
      "6223361000000000001": [rec("6223361000000000001", 0, 25)], // active, today
      "6223361000000000002": [rec("6223361000000000002", 30, 25), rec("6223361000000000002", 40, 25)], // expired, outside window
      "6223361000000000003": [rec("6223361000000000003", 5, 25)], // submitted
      "6223361000000000004": [rec("6223361000000000004", 2, 25)], // unresolved
    };
    const states: Record<string, LinkSubmissionStatus> = { "6223361000000000003": "submitted", "6223361000000000004": "unresolved" };
    const report = await buildDailyLinkReport(
      { listDealIds: async () => [...Object.keys(data), "6223361000000000009"], history: async (d) => { if (d.endsWith("9")) throw new Error("io"); return data[d] ?? []; } },
      { statusFor: async (l) => states[l.deal_id] ?? "none" },
      NOW,
    );
    expect(report).toMatchObject({ deals_with_links: 4, links_issued_last_24h: 1, links_issued_in_window: 3, latest: { active: 1, expired: 1, submitted: 1, unresolved: 1 }, unreadable_deals: 1 });
    expect(JSON.stringify(report)).not.toMatch(/6223361000|jti_/);
  });
});
