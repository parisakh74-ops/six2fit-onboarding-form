import PDFDocument from "pdfkit";
import { LABELS, formatValue } from "@/lib/onboarding/data";
import { labelOf } from "../notion/mapping";
import type { StoredFile, SubmissionRecord } from "../ports";
import { FONT_BOLD_B64, FONT_REGULAR_B64 } from "./fonts.generated";
import { printable, visualTokens } from "./rtl";

/**
 * Human-readable copy of one onboarding submission (Persian, right to left, 6toFit brand font), stored in WorkDrive next to
 * the canonical `submission.v1.json`. The JSON stays the only source of truth: this PDF is a derived convenience copy for the
 * team (it replaces the PDF the legacy Zoho form used to put in WorkDrive) and is never read back by the system.
 *
 * Content rules:
 *  - every answer of the submission, grouped by form section, in form order, with the same Persian labels as the form;
 *  - files are not embedded: the PDF names the stored file in the same folder;
 *  - D3: the referrer's phone number (`ON-027.phone`) is never printed.
 */

export const PDF_NAME = "onboarding-form.pdf";

const OMIT = new Set(["ON-027.phone"]);

const SECTIONS: Array<[prefix: string, title: string]> = [
  ["ON", "اطلاعات فردی و سبک زندگی"],
  ["NU", "تغذیه"],
  ["TR", "تمرین"],
  ["HL", "سلامت"],
  ["MS", "اندازه‌ها و عکس‌ها"],
  ["CN", "تأییدها و رضایت‌ها"],
];

const SCOPE_FA: Record<string, string> = { Diet: "تغذیه", Training: "تمرین", Combo: "تغذیه و تمرین", CIP: "CIP" };

const ORDER = new Map(Object.keys(LABELS).map((k, i) => [k, i]));
/** Form order: the label table follows the form; a dynamic key (e.g. `NU-15.freq.x`, `HL-04.x.name`) sorts right after its base question. */
const orderOf = (key: string): number => ORDER.get(key) ?? (ORDER.get(key.split(".")[0] as string) ?? 10_000) + 0.5;

const fileName = (f: StoredFile) => `${f.key.replace(/[^A-Za-z0-9_.-]/g, "_")}-${f.sha256.slice(0, 16)}.${f.type === "application/pdf" ? "pdf" : f.type === "image/png" ? "png" : "jpg"}`;

const isEmpty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/** Rows of [label, value] per section, in form order. Exported for tests. */
export function pdfSections(record: SubmissionRecord): Array<{ title: string; rows: Array<[string, string]> }> {
  const files = new Map(record.files.map((f) => [f.key, f]));
  const keys = Object.keys(record.answers)
    .filter((k) => !k.startsWith("__") && !OMIT.has(k) && !isEmpty(record.answers[k]))
    .sort((a, b) => orderOf(a) - orderOf(b) || a.localeCompare(b));
  const out: Array<{ title: string; rows: Array<[string, string]> }> = [];
  const push = (title: string, row: [string, string]) => {
    const last = out[out.length - 1];
    if (last && last.title === title) last.rows.push(row);
    else out.push({ title, rows: [row] });
  };
  for (const key of keys) {
    const v = record.answers[key];
    const file = files.get(key);
    const value = file ? `فایل پیوست در همین پوشه: ${fileName(file)}` : key === "MS-04" && v !== "no" ? "بله، عکس‌ها ارسال شده" : formatValue(key, v);
    const section = SECTIONS.find(([p]) => key.startsWith(`${p}-`))?.[1] ?? "سایر";
    push(section, [labelOf(key), value]);
  }
  // Sections in form order even if a later section's key sorted earlier.
  const rank = (t: string) => {
    const i = SECTIONS.findIndex(([, title]) => title === t);
    return i < 0 ? SECTIONS.length : i;
  };
  return out.sort((a, b) => rank(a.title) - rank(b.title));
}

const persianDate = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    const fa = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
    return `${fa} (به وقت تهران) | ${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  } catch {
    return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  }
};

// Layout (points; A4 = 595.28 x 841.89).
const PAGE = { w: 595.28, h: 841.89, margin: 48, footer: 30 };
const INK = "#1d1d1f";
const MUTED = "#6e6e73";
const ACCENT = "#0f766e";
const BAND = "#eef5f4";

export async function buildSubmissionPdf(record: SubmissionRecord): Promise<Uint8Array> {
  const doc = new PDFDocument({
    size: "A4",
    margin: PAGE.margin,
    font: null as unknown as string, // no default Helvetica: it would be read from disk, which the server bundle does not ship
    bufferPages: true,
    info: { Title: "6toFit onboarding form", Author: "6toFit", Creator: "6toFit onboarding", CreationDate: new Date(record.submitted_at) },
  });
  doc.registerFont("fa", Buffer.from(FONT_REGULAR_B64, "base64"));
  doc.registerFont("fa-bold", Buffer.from(FONT_BOLD_B64, "base64"));

  const chunks: Buffer[] = [];
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });

  const left = PAGE.margin;
  const right = PAGE.w - PAGE.margin;
  const width = right - left;
  const bottom = PAGE.h - PAGE.margin - PAGE.footer;
  let y = PAGE.margin;

  const use = (font: "fa" | "fa-bold", size: number, color = INK) => doc.font(font).fontSize(size).fillColor(color);
  const measure = (s: string) => (s ? doc.widthOfString(s) : 0);

  /** Greedy word wrap in logical order; a token longer than the line (a key, a file name) is broken by characters. */
  const wrap = (text: string, max: number): string[] => {
    const lines: string[] = [];
    for (const para of printable(text).split("\n")) {
      let line = "";
      for (const word of para.split(" ").filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word;
        if (measure(candidate) <= max) {
          line = candidate;
          continue;
        }
        if (line) lines.push(line);
        if (measure(word) <= max) {
          line = word;
          continue;
        }
        let piece = "";
        for (const ch of word) {
          if (measure(piece + ch) > max && piece) {
            lines.push(piece);
            piece = "";
          }
          piece += ch;
        }
        line = piece;
      }
      lines.push(line);
    }
    return lines;
  };

  /** Draws one line right-aligned at `rightEdge`, run by run in visual order. */
  const drawLine = (line: string, rightEdge: number, top: number) => {
    const tokens = visualTokens(line);
    const widths = tokens.map((t) => measure(t.text));
    let x = rightEdge - widths.reduce((s, w) => s + w, 0);
    tokens.forEach((t, i) => {
      if (!t.space) doc.text(t.text, x, top, { lineBreak: false });
      x += widths[i] as number;
    });
  };

  const lineHeight = (size: number) => size * 1.75;
  const ensure = (needed: number) => {
    if (y + needed <= bottom) return;
    doc.addPage();
    y = PAGE.margin;
  };

  // --- header
  const name = typeof record.answers["ON-01"] === "string" ? (record.answers["ON-01"] as string) : "";
  use("fa-bold", 18, ACCENT);
  drawLine("فرم آنبوردینگ 6toFit", right, y);
  y += lineHeight(18);
  use("fa", 10, MUTED);
  const meta = [
    name ? `نام: ${name}` : "",
    `تاریخ ثبت: ${persianDate(record.submitted_at)}`,
    `نوع برنامه: ${SCOPE_FA[record.scope] ?? record.scope}${record.entitlements.length ? ` | امکانات: ${record.entitlements.join("، ")}` : ""}`,
    `کد فرم: ${record.unique_form_key}`,
  ].filter(Boolean);
  for (const m of meta) {
    for (const l of wrap(m, width)) {
      drawLine(l, right, y);
      y += lineHeight(10);
    }
  }
  y += 6;
  doc.moveTo(left, y).lineTo(right, y).lineWidth(1).strokeColor(ACCENT).stroke();
  y += 14;

  // --- sections
  for (const section of pdfSections(record)) {
    ensure(lineHeight(13) + 10 + lineHeight(10) + lineHeight(11));
    doc.rect(left, y - 2, width, lineHeight(13)).fill(BAND);
    use("fa-bold", 13, ACCENT);
    drawLine(section.title, right - 8, y + 1);
    y += lineHeight(13) + 8;
    for (const [label, value] of section.rows) {
      use("fa", 11, INK);
      const valueLines = wrap(value, width - 12);
      use("fa-bold", 10, MUTED);
      const labelLines = wrap(label, width);
      ensure(labelLines.length * lineHeight(10) + lineHeight(11));
      for (const l of labelLines) {
        drawLine(l, right, y);
        y += lineHeight(10);
      }
      use("fa", 11, INK);
      for (const l of valueLines) {
        ensure(lineHeight(11));
        drawLine(l, right - 12, y);
        y += lineHeight(11);
      }
      y += 6;
    }
    y += 8;
  }

  // --- footer on every page
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    use("fa", 8, MUTED);
    const footerY = PAGE.h - PAGE.margin - 10;
    doc.moveTo(left, footerY - 6).lineTo(right, footerY - 6).lineWidth(0.5).strokeColor("#d2d2d7").stroke();
    drawLine(`صفحه ${i - range.start + 1} از ${range.count}`, right, footerY);
    drawLine("6toFit", left + measure("6toFit"), footerY);
  }

  doc.end();
  return done;
}
