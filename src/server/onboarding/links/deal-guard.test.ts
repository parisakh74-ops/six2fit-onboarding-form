// @vitest-environment node
// D-3 launch-minimum controls: Deal guard (legacy link, remaining package, recent completion) and the counts-only daily report. MOCKS ONLY.
import { describe, expect, it } from "vitest";
import { SECRET } from "../fixtures";
import { buildDailyLinkReport } from "./daily-report";
import { createLinkIssuer } from "./issuer";
import { ExplicitProductMap } from "./product-map";
import { InMemoryIssuedLinkStore } from "./status";
import { verifyLinkToken } from "../tokens";
import type { ContactView, CrmDealReader, DealView, IssuedLinkRecord, LinkSubmissionStatus, SubmissionStatusReader } from "./types";

const BASE = "https://onboarding-staging.6tofit.com";
const ORG = "850673613";
const DEAL = "6223361000127220003";
const CONTACT = "6223361000127220001";
const PRODUCT = "6223361000999000001";
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const DAY = 86_400_000;

function setup(deal: Partial<DealView> = {}, completedAt: string | null = null, guard: { windowDays: number } | null = { windowDays: 25 }) {
  const facts = { completedAt, submittedAt: null as number | null, now: NOW, prior: false };
  const view: DealView = { id: DEAL, orgId: ORG, contactId: CONTACT, productId: PRODUCT, productName: "P", productRelatedTo: null, remainingPackage: 3, legacyLinkCleared: false, ...deal };
  const crm: CrmDealReader = {
    getDeal: async () => view,
    getContact: async (): Promise<ContactView> => ({ id: CONTACT, email: "x@example.invalid", phone: null, mobile: null }),
    hasPriorRequests: async () => facts.prior,
    latestCompletedRequestAt: async () => facts.completedAt,
  };
  const links = new InMemoryIssuedLinkStore();
  const status: { state: LinkSubmissionStatus; jti?: string } = { state: "none" };
  const submissions: SubmissionStatusReader = {
    // Only the first link is submitted; later links are new.
    statusFor: async (l) => (status.state === "submitted" && l.jti !== status.jti ? "none" : status.state),
    submittedAt: async () => facts.submittedAt,
  };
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
    now: () => facts.now,
    ...(guard ? { dealGuard: guard } : {}),
  });
  /** Issues the first link, marks it submitted at NOW and moves the clock `days` ahead. */
  const submitFirst = async (days: number) => {
    const a = await issuer.issue(DEAL);
    if (!a.ok) throw new Error("unreachable");
    status.state = "submitted";
    status.jti = a.jti;
    Object.assign(facts, { submittedAt: NOW, completedAt: new Date(NOW).toISOString(), now: NOW + days * DAY, prior: true });
    return a;
  };
  return { issuer, links, status, facts, view, submitFirst };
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
    w.status.jti = (await w.links.latestFor(DEAL))?.jti as string;
    expect(await w.issuer.issue(DEAL)).toMatchObject({ ok: false, error_code: "ALREADY_SUBMITTED" });
  });

  it("the refusal writes nothing to the registry", async () => {
    const w = setup({ remainingPackage: 0 });
    await w.issuer.issue(DEAL);
    expect(w.links.count(DEAL)).toBe(0);
  });
});

describe("next cycle after a submitted link (BL-018)", () => {
  const renew = { renewal: true };

  it("a renewal after the window issues a NEW link, not a first request; clicking again reuses it", async () => {
    const w = setup();
    const a = await w.submitFirst(26);
    const b = await w.issuer.issue(DEAL, renew);
    if (!b.ok) throw new Error(b.error_code);
    expect([b.status, b.jti === a.jti, b.is_first_request]).toEqual(["issued", false, false]);
    const token = new URL(b.urls.fa).searchParams.get("session") as string;
    expect(verifyLinkToken(token, SECRET, w.facts.now)).toMatchObject({ jti: b.jti, isFirstRequest: false });
    expect(await w.issuer.issue(DEAL, renew)).toMatchObject({ ok: true, status: "reused", jti: b.jti });
    expect(w.links.count(DEAL)).toBe(2);
  });

  it("two simultaneous renewal clicks give one new link", async () => {
    const w = setup();
    await w.submitFirst(26);
    const [a, b] = await Promise.all([w.issuer.issue(DEAL, renew), w.issuer.issue(DEAL, renew)]);
    if (!a.ok || !b.ok) throw new Error("unreachable");
    expect(a.jti).toBe(b.jti);
    expect(w.links.count(DEAL)).toBe(2);
  });

  it("the window opens exactly at 25 days", async () => {
    const early = setup();
    await early.submitFirst(24.99);
    expect(await early.issuer.issue(DEAL, renew)).toMatchObject({ ok: false, error_code: "ALREADY_SUBMITTED" });
    const due = setup();
    await due.submitFirst(25);
    expect((await due.issuer.issue(DEAL, renew)).ok).toBe(true);
  });

  it("without renewal (automatic sender) a submitted link always stops", async () => {
    const w = setup();
    await w.submitFirst(200);
    expect(await w.issuer.issue(DEAL)).toMatchObject({ ok: false, error_code: "ALREADY_SUBMITTED" });
    expect(w.links.count(DEAL)).toBe(1);
  });

  it("no remaining package: refused with its own reason", async () => {
    const w = setup();
    await w.submitFirst(26);
    w.view.remainingPackage = 0;
    expect(await w.issuer.issue(DEAL, renew)).toMatchObject({ ok: false, error_code: "NO_REMAINING_PACKAGE" });
  });

  it("a newer Request completed on another path blocks the cycle", async () => {
    const w = setup();
    await w.submitFirst(40);
    w.facts.completedAt = new Date(NOW + 30 * DAY).toISOString();
    expect(await w.issuer.issue(DEAL, renew)).toMatchObject({ ok: false, error_code: "RECENT_COMPLETED_REQUEST" });
  });

  it("CRM search lag: a fresh submission in our ledger blocks although the CRM still shows only the old Request", async () => {
    const w = setup();
    await w.submitFirst(60);
    w.facts.submittedAt = w.facts.now - 60_000;
    expect(await w.issuer.issue(DEAL, renew)).toMatchObject({ ok: false, error_code: "ALREADY_SUBMITTED" });
  });

  it("stays closed without a completed Request, a submission time, the guards, or for a Consultation", async () => {
    const noRequest = setup();
    await noRequest.submitFirst(26);
    noRequest.facts.completedAt = null;
    const noTime = setup();
    await noTime.submitFirst(26);
    noTime.facts.submittedAt = null;
    const noGuard = setup({}, null, null);
    await noGuard.submitFirst(26);
    const consult = setup({ productRelatedTo: "Consultation", remainingPackage: null });
    await consult.submitFirst(26);
    for (const w of [noRequest, noTime, noGuard, consult]) expect(await w.issuer.issue(DEAL, renew)).toMatchObject({ ok: false, error_code: "ALREADY_SUBMITTED" });
  });

  it("an unresolved submission still stops a renewal", async () => {
    const w = setup();
    await w.submitFirst(26);
    w.status.state = "unresolved";
    expect(await w.issuer.issue(DEAL, renew)).toMatchObject({ ok: false, error_code: "SUBMISSION_UNRESOLVED" });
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
