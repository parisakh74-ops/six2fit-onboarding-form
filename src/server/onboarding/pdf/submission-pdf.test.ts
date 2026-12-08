import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SubmissionRecord } from "../ports";
import { visualRuns } from "./rtl";
import { buildSubmissionPdf, pdfSections } from "./submission-pdf";

// Synthetic data only (no real customer data).
export const SAMPLE: SubmissionRecord = {
  subject_key: "sk_synthetic",
  unique_form_key: "onb2_6223361000000000001_SyntheticKey000000000000",
  fingerprint: "0".repeat(64),
  scope: "Combo",
  subject: { kind: "deal", dealId: "6223361000000000001" } as unknown as SubmissionRecord["subject"],
  link_id: "lnk_synthetic",
  entitlements: [],
  verification_state: {},
  submitted_at: "2026-12-08T10:30:00.000Z",
  files: [{ key: "MS-05.front", name: "front.jpg", type: "image/jpeg", size: 2048, sha256: "a".repeat(64) }],
  answers: {
    "ON-01": "کاربر آزمایشی", "ON-02": "1990-05-01", "ON-03": "female", "ON-04": "IR", "ON-05": "تهران",
    "ON-06.iso": "IR", "ON-06.cc": "+98", "ON-06.n": "9120000000", "ON-07": "synthetic@example.com",
    "ON-08": 165, "ON-09.kg": 72.5, "ON-11": "lose", "ON-12.kg": 62,
    "ON-027": "yes", "ON-027.name": "معرف آزمایشی", "ON-027.phone": "+15550000000",
    "ON-15.sleep": "23:30", "ON-15.wake": "07:00", "ON-21.note": "درد خفیف در ۲ روز اول (PMS)",
    "NU-01": "omni", "NU-05": "iranian", "NU-06.breakfast": "نان و پنیر، چای", "NU-22": "روزی ۲ لیوان قهوه می‌خورم و Diet Coke هم دوست دارم.",
    "TR-01": "gym", "TR-02": "10 squats", "TR-03": "4", "TR-04": "1.5", "TR-05": "home", "TR-06": ["dumbbell", "loop"],
    "TR-09": "یک یادداشت بلند آزمایشی برای بررسی شکستن خط در PDF که باید در چند خط نمایش داده شود و ترتیب کلمات فارسی و English words و اعداد مثل 120 و 3.5 درست بماند.",
    "HL-02": ["thyroid"], "HL-04": ["hormonal"], "HL-04.hormonal.name": "لووتیروکسین", "HL-04.hormonal.dose": "50 mcg",
    "MS-04": "yes", "MS-05.front": { name: "front.jpg" } as unknown as string,
    "CN-01": true, "CN-02": true, "CN-03": true,
  } as SubmissionRecord["answers"],
};

describe("submission PDF", () => {
  it("lists every answer by section in form order, names stored files and never prints the referrer phone (D3)", () => {
    const sections = pdfSections(SAMPLE);
    expect(sections.map((s) => s.title)).toEqual(["اطلاعات فردی و سبک زندگی", "تغذیه", "تمرین", "سلامت", "اندازه‌ها و عکس‌ها", "تأییدها و رضایت‌ها"]);
    const all = sections.flatMap((s) => s.rows);
    expect(JSON.stringify(all)).not.toContain("15550000000");
    expect(all.some(([, v]) => v.includes("MS-05.front-aaaaaaaaaaaaaaaa.jpg"))).toBe(true);
    const on = (sections[0] as { rows: Array<[string, string]> }).rows.map(([l]) => l);
    expect(on[0]).toBe("نام و نام خانوادگی");
    expect(on.indexOf("نام فرد معرف")).toBeGreaterThan(on.indexOf("هدف اصلی"));
    const hl = (sections[3] as { rows: Array<[string, string]> }).rows.map(([l]) => l);
    expect(hl.indexOf("داروها")).toBeLessThan(hl.findIndex((l) => l.endsWith("— نام")));
    expect(all.filter(([, v]) => v === "").length).toBe(0);
  });

  it("builds a PDF with the embedded brand font", async () => {
    const bytes = await buildSubmissionPdf(SAMPLE);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(new TextDecoder("latin1").decode(bytes)).toMatch(/IRANYekanX/);
    if (process.env["S2F_PDF_SAMPLE"]) writeFileSync(process.env["S2F_PDF_SAMPLE"], bytes);
  });

  it("orders mixed Persian / digits / Latin runs visually (right to left, LTR runs kept intact)", () => {
    const runs = visualRuns("وزن 75 کیلوگرم");
    expect(runs.map((r) => r.text.trim()).filter(Boolean)).toEqual(["کیلوگرم", "75", "وزن"]);
    const latin = visualRuns("برند 6toFit عالی");
    expect(latin.map((r) => r.text.trim()).filter(Boolean)).toEqual(["عالی", "6toFit", "برند"]);
    expect(visualRuns("hello world")).toEqual([{ text: "hello world", rtl: false }]);
  });
});
