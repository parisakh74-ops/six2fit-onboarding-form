// @vitest-environment node
// P2 to P4: links per order item, their question sets and the product on the Request. MOCKS ONLY, synthetic data.
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MOCK_ACCOUNTS_DOMAIN, MOCK_API_DOMAIN, MOCK_ORG_ID, MockZoho } from "../crm/mock-zoho";
import { buildRequestsRecord } from "../crm/requests-mapping";
import { PRODUCTION_REQUESTS_FIELDS } from "../crm/requests-fields.production";
import { SECRET, validAnswers } from "../fixtures";
import type { OnboardingStore, SubmissionRecord } from "../ports";
import { toNotionSubmission } from "../notion/runtime";
import { createOnboardingService } from "../service";
import { verifyLinkToken } from "../tokens";
import { buildDocument } from "../workdrive/storage";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signIssuerRequest } from "./auth";
import { createCrmReader } from "./crm-reader";
import { buildDailyLinkReport } from "./daily-report";
import { DealSubjectDirectory } from "./deal-directory";
import { ISSUE_LINK_PATH, handleIssueLink } from "./http";
import { createLinkIssuer, type IssueResult } from "./issuer";
import { formProductName } from "./order-items";
import { ExplicitProductMap } from "./product-map";
import { FileIssuedLinkStore } from "./registry";
import type { CrmDealReader, DealRequestView, DealView, OrderItemView } from "./types";
import { sessionFromUrl } from "./urls";

const ORG = "850673613";
const DEAL = "6223361000127220003";
const CONTACT = "6223361000127220001";
const COMBO = "6223361000999000001";
const SNACK = "6223361000999000002";
const CELL = "6223361000999000003";
const GLUTE = "6223361000999000004";
const NOW = Date.UTC(2026, 11, 30, 12, 0, 0);
const DAY = 86_400_000;

const row = (productId: string, formType: string, over: Partial<OrderItemView> = {}): OrderItemView => ({
  productId, productName: `S2F-TEST ${formType}`, cancelled: false, requiresForm: formType !== "None" && formType !== "GluteLab", formType, serviceType: `S2F-TEST ${formType} service`, durationMonths: 1, quantity: 1, ...over,
});
const main = (over: Partial<OrderItemView> = {}) => row(COMBO, "Main", { durationMonths: 3, ...over });
const snack = (over: Partial<OrderItemView> = {}) => row(SNACK, "Snack", over);
const cell = (over: Partial<OrderItemView> = {}) => row(CELL, "Cellulite", { durationMonths: 3, ...over });

let dir: string;
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), "s2f-items-"))));
afterEach(async () => rm(dir, { recursive: true, force: true }));

function world(items: OrderItemView[], o: { on?: boolean; guard?: boolean; scope?: "Combo" | "Diet" } = {}) {
  const w = { items, requests: [] as DealRequestView[], now: NOW, submitted: new Map<string, number>(), itemReads: 0 };
  const deal: DealView = { id: DEAL, orgId: ORG, contactId: CONTACT, productId: COMBO, productName: "S2F-TEST Combo", productRelatedTo: "S2F-TEST related", remainingPackage: 3 };
  const crm: CrmDealReader = {
    getDeal: async () => deal,
    getContact: async () => ({ id: CONTACT, email: "s2f-test@example.invalid", phone: null, mobile: null }),
    hasPriorRequests: async () => w.requests.length > 0,
    latestCompletedRequestAt: async () => w.requests.map((r) => r.completedAt ?? "").sort().at(-1) || null,
    getOrderItems: async () => { w.itemReads += 1; return w.items; },
    getDealRequests: async () => w.requests,
  };
  const products = new ExplicitProductMap({ [COMBO]: { scope: o.scope ?? "Combo", entitlements: [] } });
  const links = new FileIssuedLinkStore(dir);
  const submissions = { statusFor: async (l: { jti: string }) => (w.submitted.has(l.jti) ? ("submitted" as const) : ("none" as const)), submittedAt: async (l: { jti: string }) => w.submitted.get(l.jti) ?? null };
  const on = o.on !== false;
  const issuer = createLinkIssuer({
    crm, products, links, submissions, isRevoked: async () => false, secret: SECRET, baseUrl: "https://onboarding-staging.6tofit.com", expectedOrgId: ORG,
    ttlSeconds: 14 * 86400, now: () => w.now, orderItems: on, ...(o.guard === false ? {} : { dealGuard: { windowDays: 25 } }),
  });
  const saved: SubmissionRecord[] = [];
  const store: OnboardingStore = {
    get: async () => null,
    create: async (_k, r) => { saved.push(r); return { status: "created", record: { fingerprint: r.fingerprint, submitted_at: r.submitted_at } }; },
  };
  const service = createOnboardingService({ store, directory: new DealSubjectDirectory({ crm, products, expectedOrgId: ORG, orderItems: on }), sink: { put: async () => "ref" }, secret: SECRET, now: () => w.now });
  /** The form was submitted now: our ledger and the CRM both know it. */
  const complete = (r: Ok, productId: string) => { w.submitted.set(r.jti, w.now); w.requests.push({ productId, completedAt: new Date(w.now).toISOString() }); };
  return { ...w, w, deal, issuer, links, submissions, service, saved, complete };
}
type Ok = Extract<IssueResult, { ok: true }>;
const ok = (r: IssueResult): Ok => { if (!r.ok) throw new Error(r.error_code); return r; };
const tokenOf = (r: Ok) => sessionFromUrl(r.urls.fa) as string;
const claims = (r: Ok) => verifyLinkToken(tokenOf(r), SECRET, NOW);

describe("P2 one link per item", () => {
  it("Combo + Snack: two links live side by side, each reused on its own", async () => {
    const { issuer, links } = world([main(), snack()]);
    const a = ok(await issuer.issue(DEAL, { itemProductId: COMBO }));
    const b = ok(await issuer.issue(DEAL, { itemProductId: SNACK }));
    expect(a).toMatchObject({ status: "issued", scope: "Combo", item_product_id: COMBO, covers_product_ids: [COMBO] });
    expect(b).toMatchObject({ status: "issued", scope: "Training", item_product_id: SNACK, covers_product_ids: [SNACK] });
    expect(b.jti).not.toBe(a.jti);
    expect(ok(await issuer.issue(DEAL, { itemProductId: COMBO }))).toMatchObject({ status: "reused", jti: a.jti });
    expect(ok(await issuer.issue(DEAL, { itemProductId: SNACK }))).toMatchObject({ status: "reused", jti: b.jti });
    expect((await readdir(dir)).sort()).toEqual([`deal_${DEAL}`, `deal_${DEAL}_item_${SNACK}`]);
    expect(await links.listDealIds()).toEqual([DEAL]);
  });

  it("a finished Combo form does not block the Snack form, and each item keeps its own cycles", async () => {
    const x = world([main(), snack()]);
    const a = ok(await x.issuer.issue(DEAL));
    x.complete(a, COMBO);
    const b = ok(await x.issuer.issue(DEAL, { itemProductId: SNACK }));
    x.complete(b, SNACK);
    x.w.now += 30 * DAY;
    // Snack was bought once: no second form, even for staff. Combo (3 months) goes on, only when staff ask for the next cycle.
    expect(await x.issuer.issue(DEAL, { itemProductId: SNACK, renewal: true })).toMatchObject({ ok: false, error_code: "NO_REMAINING_PACKAGE" });
    expect(await x.issuer.issue(DEAL, { itemProductId: COMBO })).toMatchObject({ ok: false, error_code: "ALREADY_SUBMITTED" });
    expect(ok(await x.issuer.issue(DEAL, { itemProductId: COMBO, renewal: true })).jti).not.toBe(a.jti);
  });

  it("the 25-day window looks at the item's own last form", async () => {
    const x = world([main(), snack({ durationMonths: 3 })]);
    x.w.requests.push({ productId: COMBO, completedAt: new Date(NOW - DAY).toISOString() });
    expect(await x.issuer.issue(DEAL, { itemProductId: COMBO })).toMatchObject({ error_code: "RECENT_COMPLETED_REQUEST" });
    expect((await x.issuer.issue(DEAL, { itemProductId: SNACK })).ok).toBe(true);
  });

  it("a Request without a product counts for the main product", async () => {
    const x = world([main({ durationMonths: 1 }), snack()]);
    x.w.requests.push({ productId: null, completedAt: new Date(NOW - 40 * DAY).toISOString() });
    expect(await x.issuer.issue(DEAL)).toMatchObject({ error_code: "NO_REMAINING_PACKAGE" });
    expect((await x.issuer.issue(DEAL, { itemProductId: SNACK })).ok).toBe(true);
  });

  it("refuses what must not get a link", async () => {
    const x = world([main(), snack({ cancelled: true }), row(GLUTE, "GluteLab")]);
    expect(await x.issuer.issue(DEAL, { itemProductId: SNACK })).toMatchObject({ error_code: "ITEM_CANCELLED" });
    expect(await x.issuer.issue(DEAL, { itemProductId: GLUTE })).toMatchObject({ error_code: "ITEM_HAS_NO_FORM" });
    expect(await x.issuer.issue(DEAL, { itemProductId: CELL })).toMatchObject({ error_code: "ITEM_NOT_FOUND" });
  });

  it("simultaneous clicks on both items give exactly one link each", async () => {
    const { issuer } = world([main(), snack()]);
    const all = await Promise.all([COMBO, SNACK, COMBO, SNACK, COMBO, SNACK].map((itemProductId) => issuer.issue(DEAL, { itemProductId })));
    expect(new Set(all.map((r) => ok(r).jti)).size).toBe(2);
  });

  it("the daily report counts the Deal once and both links", async () => {
    const x = world([main(), snack()]);
    x.complete(ok(await x.issuer.issue(DEAL)), COMBO);
    await x.issuer.issue(DEAL, { itemProductId: SNACK });
    expect(await buildDailyLinkReport(x.links, x.submissions, NOW)).toMatchObject({ deals_with_links: 1, links_issued_last_24h: 2, latest: { submitted: 1, active: 1 } });
  });

  it("the internal endpoint takes the item and refuses a malformed one", async () => {
    const { issuer } = world([main(), snack()]);
    const callerSecret = "issuer-caller-secret-0123456789abcdef0123";
    const call = (payload: unknown) => {
      const body = JSON.stringify(payload);
      const ts = NOW / 1000;
      const headers = { [TIMESTAMP_HEADER]: String(ts), [SIGNATURE_HEADER]: signIssuerRequest(callerSecret, ts, "POST", ISSUE_LINK_PATH, body) };
      return handleIssueLink(new Request(`https://onboarding-staging.6tofit.com${ISSUE_LINK_PATH}`, { method: "POST", headers, body }), { issuer, callerSecret, now: () => NOW });
    };
    const good = await call({ deal_id: DEAL, item_product_id: SNACK });
    expect(good.status).toBe(200);
    expect(await good.json()).toMatchObject({ scope: "Training", item_product_id: SNACK });
    for (const bad of [123, "", "abc", null]) expect((await call({ deal_id: DEAL, item_product_id: bad })).status).toBe(400);
  });
});

describe("P3 question sets", () => {
  it("Combo + Cellulite share one form: asking for either gives the same link with the cellulite questions", async () => {
    const { issuer } = world([main(), cell()]);
    const a = ok(await issuer.issue(DEAL, { itemProductId: COMBO }));
    expect(a).toMatchObject({ scope: "Combo", entitlements: ["cellulite"], item_product_id: COMBO, covers_product_ids: [COMBO, CELL] });
    expect(ok(await issuer.issue(DEAL, { itemProductId: CELL }))).toMatchObject({ status: "reused", jti: a.jti, item_product_id: COMBO });
  });

  it("Cellulite has its own form when no main form serves it (main cancelled, or its cycles are used up)", async () => {
    const own = { scope: "Combo", entitlements: ["cellulite"], item_product_id: CELL, covers_product_ids: [CELL] };
    expect(await world([main({ cancelled: true }), cell()]).issuer.issue(DEAL, { itemProductId: CELL })).toMatchObject(own);
    await rm(dir, { recursive: true, force: true });
    const x = world([main({ durationMonths: 1 }), cell()]);
    x.w.requests.push({ productId: COMBO, completedAt: new Date(NOW - 40 * DAY).toISOString() });
    expect(await x.issuer.issue(DEAL, { itemProductId: CELL })).toMatchObject(own);
  });

  it("the Snack link opens and takes workout answers only; a cancelled Snack no longer opens", async () => {
    const x = world([main(), snack()]);
    const b = ok(await x.issuer.issue(DEAL, { itemProductId: SNACK }));
    expect(await x.service.bootstrap(tokenOf(b))).toMatchObject({ status: 200, body: { scope: "Training", entitlements: [] } });
    x.w.items = [main(), snack({ cancelled: true })];
    expect(await x.service.bootstrap(tokenOf(b))).toMatchObject({ status: 403 });
  });

  it("a submitted link stays 'eligible' after its cycle is used, so the customer sees 'already submitted'", async () => {
    const x = world([main(), snack()]);
    const b = ok(await x.issuer.issue(DEAL, { itemProductId: SNACK }));
    x.complete(b, SNACK);
    expect((await x.service.bootstrap(tokenOf(b))).status).toBe(200); // this store never reports a submission; the directory must not refuse
  });
});

describe("P4 the Request carries its own product", () => {
  const submit = (x: ReturnType<typeof world>, r: Ok) => {
    const id = "0f0e0d0c-0b0a-4000-8000-000000000001";
    const answers = Object.fromEntries(Object.entries(validAnswers(r.scope as "Combo")).map(([k, v]) => [k, String(v)]));
    return x.service.submit({ token: tokenOf(r), submissionId: id, idempotencyKey: id, answers, verificationState: "{}", files: {} });
  };
  const crmRecord = (r: SubmissionRecord) => buildRequestsRecord(r, { persistence: "workdrive-key", maxRawChars: 31_000, setNewRecordFlag: false, allowedFields: new Set(PRODUCTION_REQUESTS_FIELDS) }).record;

  it("two forms of one order give two Requests, each with its own product", async () => {
    const x = world([main(), snack()]);
    for (const p of [COMBO, SNACK]) expect(await submit(x, ok(await x.issuer.issue(DEAL, { itemProductId: p })))).toMatchObject({ status: 200 });
    const [a, b] = x.saved.map(crmRecord);
    expect(a).toMatchObject({ Deal: { id: DEAL }, Product: { id: COMBO }, Product_Related_To: "S2F-TEST related" });
    expect(b).toMatchObject({ Deal: { id: DEAL }, Product: { id: SNACK }, Product_Related_To: "S2F-TEST Snack service" });
    expect(a!["uniqueformkey"]).not.toBe(b!["uniqueformkey"]);
    const s = x.saved[1] as SubmissionRecord;
    expect(buildDocument(s, [])).toMatchObject({ item_product_id: SNACK });
    expect(toNotionSubmission(s)).toMatchObject({ dealId: DEAL, itemProductId: SNACK });
  });

  it("marks the Request of a form that carried the cellulite questions, only for order items and only where the field exists", async () => {
    const x = world([main(), snack()]);
    await submit(x, ok(await x.issuer.issue(DEAL, { itemProductId: SNACK })));
    const plain = x.saved[0] as SubmissionRecord;
    const shared: SubmissionRecord = { ...plain, item_product_id: COMBO, scope: "Combo", entitlements: ["cellulite"] };
    const opts = { persistence: "workdrive-key" as const, maxRawChars: 31_000, setNewRecordFlag: false };
    expect(buildRequestsRecord(shared, opts).record).toMatchObject({ Covers_Cellulite: true, Product: { id: COMBO } });
    expect(buildRequestsRecord(plain, opts).record).not.toHaveProperty("Covers_Cellulite");
    const { item_product_id: _item, ...legacy } = shared;
    expect(buildRequestsRecord(legacy as SubmissionRecord, opts).record).not.toHaveProperty("Covers_Cellulite");
    expect(crmRecord(shared)).not.toHaveProperty("Covers_Cellulite"); // Production has no such field yet
  });

  it("the shared form's Notion page names both products", () => {
    const both = [main(), cell()];
    expect(formProductName(COMBO, ["cellulite"], both)).toBe("S2F-TEST Main + S2F-TEST Cellulite");
    expect(formProductName(COMBO, [], both)).toBe("S2F-TEST Main");
    expect(formProductName(COMBO, ["cellulite"], [main(), cell({ cancelled: true })])).toBe("S2F-TEST Main");
    expect(formProductName(CELL, ["cellulite"], both)).toBe("S2F-TEST Cellulite");
    expect(formProductName(SNACK, [], both)).toBeNull();
  });

  it("refuses to drop the product silently when the organisation has no such field", async () => {
    const x = world([main(), snack()]);
    await submit(x, ok(await x.issuer.issue(DEAL, { itemProductId: SNACK })));
    const without = new Set([...PRODUCTION_REQUESTS_FIELDS].filter((f) => f !== "Product"));
    expect(() => buildRequestsRecord(x.saved[0] as SubmissionRecord, { persistence: "workdrive-key", maxRawChars: 31_000, setNewRecordFlag: false, allowedFields: without })).toThrowError(expect.objectContaining({ code: "REQUEST_FIELD_MISSING" }));
  });

  it("a Deal without rows is exactly as before, switch on or off: same claims, no product on the Request", async () => {
    for (const on of [true, false]) {
      const x = world([], { on });
      const r = ok(await x.issuer.issue(DEAL));
      expect(Object.keys(r)).not.toContain("item_product_id");
      expect(Object.keys(JSON.parse(Buffer.from(tokenOf(r).split(".")[0] as string, "base64url").toString()))).toEqual(["v", "deal_id", "jti", "scope", "entitlements", "exp", "is_first_request", "product_related_to"]);
      expect(claims(r)).not.toHaveProperty("itemProductId");
      expect(await submit(x, r)).toMatchObject({ status: 200 });
      expect(x.saved[0]).not.toHaveProperty("item_product_id");
      expect(crmRecord(x.saved[0] as SubmissionRecord)).not.toHaveProperty("Product");
      expect(buildDocument(x.saved[0] as SubmissionRecord, [])).not.toHaveProperty("item_product_id");
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("switch off: rows are never read, an item request is refused and an item link does not open as a main link", async () => {
    const onWorld = world([main(), snack()]);
    const link = ok(await onWorld.issuer.issue(DEAL, { itemProductId: SNACK }));
    const x = world([main(), snack()], { on: false });
    expect(await x.issuer.issue(DEAL, { itemProductId: SNACK })).toMatchObject({ error_code: "ITEM_LINKS_DISABLED" });
    expect((await x.issuer.issue(DEAL)).ok).toBe(true);
    expect((await x.service.bootstrap(tokenOf(link))).status).toBe(503);
    expect(x.w.itemReads).toBe(0);
  });
});

describe("CRM reader: order rows", () => {
  const ENV: Record<string, string> = {
    SIX2FIT_ONBOARDING_CRM_ENABLED: "true", SIX2FIT_ZOHO_ENVIRONMENT: "sandbox", SIX2FIT_ZOHO_ORG_ZGID: MOCK_ORG_ID, SIX2FIT_ZOHO_API_DOMAIN: MOCK_API_DOMAIN,
    SIX2FIT_ZOHO_ACCOUNTS_DOMAIN: MOCK_ACCOUNTS_DOMAIN, SIX2FIT_ZOHO_MODULE_ID_PREFIX: "6223361000", SIX2FIT_ZOHO_CLIENT_ID: "synthetic-client", SIX2FIT_ZOHO_CLIENT_SECRET: "synthetic-secret-value",
    SIX2FIT_ZOHO_REFRESH_TOKEN: "synthetic-refresh", SIX2FIT_ONBOARDING_RAW_FIELD: "Onboarding_Raw_JSON", SIX2FIT_ZOHO_TIMEOUT_MS: "200",
  };
  const reader = (answers: Record<string, unknown>) => {
    const zoho = new MockZoho();
    const fetch = (async (url: string, init: { method: string }) => {
      const hit = answers[new URL(url).pathname.replace("/crm/v8", "")];
      return hit ? new Response(JSON.stringify({ data: [hit] }), { status: 200, headers: { "content-type": "application/json" } }) : zoho.fetch(url, init as never);
    }) as never;
    return createCrmReader(ENV, { fetch, now: () => Date.now(), sleep: async () => undefined }).reader;
  };

  it("reads each row with the form facts of its product; empty counts are 1", async () => {
    const r = reader({
      [`/Deals/${DEAL}`]: { id: DEAL, Order_Items: [{ Item_Product: { id: SNACK, name: "S2F-TEST Snack" }, Quantity: null, Cancelled: false }] },
      [`/Products/${SNACK}`]: { id: SNACK, Requires_Onboarding_Form: true, Form_Type: "Snack", Service_Type: "Snack Fitness", Package_Duration_months: null },
    });
    expect(await r.getOrderItems(DEAL)).toEqual([{ productId: SNACK, productName: "S2F-TEST Snack", cancelled: false, requiresForm: true, formType: "Snack", serviceType: "Snack Fitness", durationMonths: 1, quantity: 1 }]);
  });

  it("null rows = an ordinary Deal; an answer without the subform is an error, never 'no rows'", async () => {
    expect(await reader({ [`/Deals/${DEAL}`]: { id: DEAL, Order_Items: null } }).getOrderItems(DEAL)).toEqual([]);
    await expect(reader({ [`/Deals/${DEAL}`]: { id: DEAL } }).getOrderItems(DEAL)).rejects.toMatchObject({ code: "UNAVAILABLE" });
  });
});
