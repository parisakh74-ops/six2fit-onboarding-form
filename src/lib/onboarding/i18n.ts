import { byIso, flagOf } from "./countries";
import { OPTS, type Opt } from "./data";
import { EN } from "./i18n-en";

/**
 * Language of the person-facing form. Persian is the default; `?lang=en` on the form link (see
 * src/server/onboarding/links/urls.ts) switches the UI to English. Only the text shown to the person changes:
 * answer codes, the submitted payload and all staff-facing output (Notion, PDF, CRM) stay as they are.
 */
export type Lang = "fa" | "en";

let current: Lang = "fa";

export const parseLang = (v: unknown): Lang => (v === "en" ? "en" : "fa");
export const setLang = (l: Lang) => { current = l; };
export const getLang = (): Lang => current;
export const isEn = () => current === "en";

/** Translate a Persian UI string; unknown strings (and Persian mode) return the input unchanged. */
export const t = (s: string): string => (current === "en" ? EN[s] ?? s : s);

/** Number formatting in the active language (Persian digits in fa, Western digits in en). */
export const num = (n: number, o?: Intl.NumberFormatOptions) => n.toLocaleString(current, o);

/** Option list with its labels (and descriptions) translated; the codes are untouched. */
export const tOpts = (opts: Opt[]): Opt[] => (current === "en" ? opts.map((o) => o.map((x, i) => (i === 0 ? x : t(x))) as Opt) : opts);

/** Review-screen value: the person-facing twin of data.ts formatValue (which stays Persian for staff output). */
export function displayValue(key: string, v: any, formatValue: (k: string, v: any) => string): string {
  if (current !== "en") return formatValue(key, v);
  const base = key.split(".")[0]!;
  if (key === "ON-04" || key === "ON-06.iso") { const c = byIso(v); return c ? `${flagOf(c.iso)} ${c.en}` : String(v); }
  const opts = OPTS[key] ?? (key.startsWith("NU-15.freq") ? OPTS["NU-15.freq"] : OPTS[base]);
  const lab = (x: string) => t(opts?.find((o) => o[0] === x)?.[1] ?? x);
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (Array.isArray(v)) return v.map(lab).join(", ");
  if (v && typeof v === "object" && "name" in v) return `📎 ${v.name}`;
  return lab(String(v));
}
