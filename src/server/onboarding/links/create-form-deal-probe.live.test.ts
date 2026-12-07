// @vitest-environment node
// OPERATOR-RUN, READ-ONLY Sandbox probe: why does the legacy Create Form button (function requestformondeal1) answer
// "Kindly ensure Product, Sell Amount, Sell Currency and Payment Date should NOT be blank."?
// Reads the metadata of the four fields it checks (api name, type, read-only, picklist options) and, for the synthetic Deal, only
// WHETHER each value is present (never the value), plus whether the Contact has an e-mail/phone/mobile and the Deal a Product.
// GET requests only. Skipped unless S2F_CREATEFORM_PROBE=1 + confirm + Sandbox environment. Result: %TEMP%\s2f_create_form_probe.json
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ZohoClient } from "../crm/client";
import { loadCrmConfig } from "../crm/config";

const env = process.env as Record<string, string | undefined>;
const ON = env["S2F_CREATEFORM_PROBE"] === "1" && env["S2F_CREATEFORM_CONFIRM"] === "S2F-READ-CREATE-FORM-DEAL" && env["SIX2FIT_ZOHO_ENVIRONMENT"] === "sandbox";
const DEAL = (env["S2F_LIVE_DEAL_ID"] ?? "").trim();
const FIELDS = ["Product", "Sales_Revenue_Manual", "Payment_Currency", "Payment_Date"] as const;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const present = (v: unknown): boolean => v !== null && v !== undefined && !(typeof v === "string" && v.trim() === "");

describe.skipIf(!ON)("Create Form: the four checked Deal fields in the Sandbox (read-only)", () => {
  it("field metadata + presence on the synthetic Deal", async () => {
    expect(DEAL).toMatch(/^6223361000\d{9}$/);
    const client = new ZohoClient(loadCrmConfig(env), { fetch: globalThis.fetch as never, now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) });
    await client.verifyEnvironment();
    const out: Record<string, unknown> = { deal: DEAL };

    const meta = await client.request("GET", "/settings/fields", { query: { module: "Deals", type: "all" } });
    const all = isObj(meta.json) && Array.isArray(meta.json["fields"]) ? (meta.json["fields"] as unknown[]).filter(isObj) : [];
    out["metadata"] = Object.fromEntries(
      [...FIELDS, "Amount", "Finance_CHECK", "Product_Related_to", "Contact_Name"].map((api) => {
        const f = all.find((x) => x["api_name"] === api);
        if (!f) return [api, { exists: false }];
        const pick = Array.isArray(f["pick_list_values"]) ? (f["pick_list_values"] as unknown[]).filter(isObj).map((p) => String(p["actual_value"])) : undefined;
        return [api, { exists: true, data_type: f["data_type"], read_only: f["read_only"], custom: f["custom_field"], required: isObj(f["system_mandatory"]) ? undefined : f["system_mandatory"], ...(pick ? { options: pick } : {}) }];
      }),
    );

    const fieldList = [...FIELDS, "Contact_Name", "Product_Related_to", "Amount", "Finance_CHECK", "Stage", "Deal_Name"].join(",");
    const d = await client.request("GET", `/Deals/${DEAL}`, { query: { fields: fieldList } });
    const row = isObj(d.json) && Array.isArray(d.json["data"]) ? (d.json["data"] as unknown[]).find(isObj) : undefined;
    out["deal_http"] = d.status;
    if (row) {
      out["deal_fields_present"] = Object.fromEntries([...FIELDS, "Product_Related_to", "Amount", "Finance_CHECK"].map((k) => [k, present(row[k])]));
      out["missing_for_create_form"] = FIELDS.filter((k) => !present(row[k]));
      const contactId = isObj(row["Contact_Name"]) && typeof row["Contact_Name"]["id"] === "string" ? row["Contact_Name"]["id"] : null;
      out["contact_linked"] = !!contactId;
      if (contactId) {
        const c = await client.request("GET", `/Contacts/${contactId}`, { query: { fields: "Email,Phone,Mobile" } });
        const cr = isObj(c.json) && Array.isArray(c.json["data"]) ? (c.json["data"] as unknown[]).find(isObj) : undefined;
        out["contact_channels_present"] = cr ? { Email: present(cr["Email"]), Phone: present(cr["Phone"]), Mobile: present(cr["Mobile"]) } : null;
      }
    }
    writeFileSync(join(tmpdir(), "s2f_create_form_probe.json"), JSON.stringify(out, null, 1) + "\n");
    expect(row).toBeDefined();
  }, 120_000);
});
