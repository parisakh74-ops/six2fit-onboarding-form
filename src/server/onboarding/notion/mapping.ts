import { byIso } from "@/lib/onboarding/countries";
import { LABELS, OPTS, formatValue } from "@/lib/onboarding/data";
import type { AnswerValue } from "../validate";
import { ageOn } from "../validate";
import { KEY_PROPERTY } from "./api";

/**
 * Onboarding answers -> legacy Notion onboarding schema (rules: changes/proposed/NOTION-ONBOARDING-MAPPING-FINAL.md).
 *
 * Principles (approved):
 *  1. A legacy property is written ONLY when the new answer has an exact semantic equivalent there.
 *  2. EVERY other answer is preserved, one line each, in `S2F Supplementary Answers` (nothing is discarded, nothing is guessed).
 *  3. Property names are matched EXACTLY, including the legacy trailing/leading/double spaces; a live test compares them with the
 *     real database schema.
 * Pure: no network, no clock (the caller passes the submission time), no secrets.
 */

/** Exact legacy/new property names (note the intentional whitespace of the legacy ones). */
export const NP = {
  firstName: "نام",
  lastName: "نام خانوادگی", // title property
  age: "سن",
  birth: "تاریخ تولد میلادی",
  country: "محل سکونت - کشور",
  city: "محل سکونت - شهر",
  phone: "شماره موبایل",
  email: "ایمیل",
  height: "قد",
  weight: "وزن فعلی",
  goalWeight: "وزن هدف - دلخواه",
  gender: "جنسیت",
  mainGoal: " هدف اصلی",
  dailyActivity: "میزان فعالیت روزانه",
  referralChannel: "کانال آشنایی",
  referralFriends: "آشنایی از طریق - دوستان و خانواده",
  referralPhone: "شماره تماس فرد معرف", // PM 2026-12-16: D3 amended, the referrer phone is shown in Notion (still never in the CRM)
  terms: "T&C",
  zohoDate: "ZOHO تاریخ تکمیل فرم",
  formType: "نوع فرم",
  productTitle: "عنوان محصول",
  trainingPlace: "محل تمرین",
  homeEquipment: "وسایل در خانه",
  fitness: "آمادگى جسمانی",
  foodPreference: "ترجیح غذاهایی | ایرانی و فرنگی",
  trainingDays: "تعداد روز ورزش/ هفته",
  trainingDuration: "مدت زمان ورزش ",
  allergy: "الرژی - حساسیت ",
  breakfast: "روتین صبحانه",
  snack: "روتین میان وعده",
  mainMeals: "روتین وعده اصلی | نهار و شام",
  water: "آب",
  supplementWish: "تمایل به استفاده مکمل",
  alcoholA: "توضیح الکل",
  alcoholB: "توضیح الکل ",
  smoking: "توضیح سیگار و دخانیات",
  pregnancy: "بارداری  و شیردهی ",
  heart: "توضیح مشکلات قلب  ؟",
  liver: "توضیح مشکلات کبدی یا اختلال در آنزیم‌های کبدی",
  lipid: "توضیح چربی خون یا کلسترول بالا",
  gi: "توضیح مشکل گوارش",
  key: KEY_PROPERTY,
  status: "S2F Sync Status",
  link: "WorkDrive Link",
  supplementary: "S2F Supplementary Answers",
} as const;

/**
 * PM 2026-12-16 ("Both A and B"): readable copies of supplementary answers in their own text columns. Group A fills empty legacy
 * columns, group B uses 18 columns added to the live database on 2026-12-16 (hidden in the Copy - Paste view). These are copies:
 * the keys are NOT marked as represented, so `S2F Supplementary Answers` still holds every answer. Each entry: column -> keys
 * (strings in order, then every key matching a RegExp, sorted).
 */
/** Answer keys never written to Notion. Empty since 2026-12-16: the PM amended D3 so the referrer phone shows in its own column. */
export const NEVER_IN_NOTION: ReadonlySet<string> = new Set<string>([]);

/**
 * PM 2026-12-16: the order in which the form asks its questions (components/onboarding/steps.tsx, step by step). The supplementary
 * text lists answers in this order. A full key (MS-07.neck) wins over its question id (MS-07); sub-keys without their own entry
 * follow their question in key order; unknown keys go last.
 */
export const QUESTION_ORDER: ReadonlyArray<string> = [
  "ON-01", "ON-02", "ON-03", "ON-04", "ON-05", "ON-06", "ON-07", "ON-08", "ON-09", "ON-11", "ON-12", "ON-027",
  "ON-13", "ON-15", "ON-15.sleep", "ON-15.wake", "ON-17", "ON-18", "ON-19", "ON-20", "ON-21",
  "NU-01", "NU-02", "NU-03", "NU-04", "NU-05", "NU-06", "NU-06.breakfast", "NU-06.lunch", "NU-06.dinner", "NU-06.snacks", "NU-06.drinks",
  "NU-08", "NU-10", "NU-11", "NU-13", "NU-14", "NU-15", "NU-16", "NU-17", "NU-18", "NU-19", "NU-21", "NU-22",
  "TR-01", "TR-02", "TR-03", "TR-04", "TR-05", "TR-06", "TR-07", "TR-08", "TR-08.location", "TR-08.onset", "TR-08.severity", "TR-08.effect", "TR-09",
  "HL-02", "HL-03a", "ON-10", "HL-03b", "HL-04", "HL-05", "HL-06", "HL-07", "HL-08", "HL-08.type", "HL-08.area", "HL-08.when", "HL-09",
  "MS-01", "MS-02", "MS-03", "MS-04", "MS-04.ack", "MS-05", "MS-07.neck", "MS-07.shoulder", "MS-07.chest", "MS-07.arm_relaxed",
  "MS-07.arm_flexed", "MS-07.thigh", "MS-07.calf", "MS-07.wrist", "MS-07", "MS-06", "MS-06.consent", "CN-01", "CN-02", "CN-03",
];
const ORDER_INDEX = new Map(QUESTION_ORDER.map((k, i) => [k, i] as const));
/** Sort answer keys in form order (see QUESTION_ORDER). */
export function formOrder(keys: Iterable<string>): string[] {
  const rank = (k: string): [number, number, string] => {
    const exact = ORDER_INDEX.get(k);
    if (exact !== undefined) return [exact, 0, ""];
    const base = ORDER_INDEX.get(k.split(".")[0]!);
    return base !== undefined ? [base, 1, k] : [Number.MAX_SAFE_INTEGER, 1, k];
  };
  return [...keys].sort((x, y) => {
    const [a1, a2, a3] = rank(x), [b1, b2, b3] = rank(y);
    return a1 - b1 || a2 - b2 || (a3 < b3 ? -1 : a3 > b3 ? 1 : 0);
  });
}

export const DETAIL_COLUMNS: ReadonlyArray<readonly [string, ReadonlyArray<string | RegExp>]> = [
  // A. existing legacy columns
  ["توضیح جراحی", ["HL-08", "HL-08.type", "HL-08.area", "HL-08.when"]],
  ["توضیح جراحی زیبایی", ["HL-07"]],
  ["توضیح مصرف دارو", ["HL-04", /^HL-04\.[a-z]+\.(name|dose)$/, "HL-06", "HL-06.name"]],
  [" مصرف مکمل در حال حاضر ", ["HL-05", "HL-05.name", "HL-05.dose", "HL-05.time", "HL-05.reason"]],
  ["توضیح احساس درد", ["TR-08", "TR-08.location", "TR-08.onset", "TR-08.severity", "TR-08.effect"]],
  ["چه نوع  فستینگی رو تجربه کردین؟", ["NU-08", "NU-08.start", "NU-08.end"]],
  ["خوراکی‌ های مورد علاقه | نوشیدنی و اسنک ها", ["NU-06.drinks"]],
  ["نظرات تکمیلی کاربر", ["NU-22", "TR-09"]],
  ["تا حالا چه رژیم هایی رو گرفتین", ["NU-11", "NU-11.detail"]],
  // B. columns added 2026-12-16
  ["شرایط سلامت", ["HL-02"]],
  ["داروی کاهش وزن / قند / اشتها", ["HL-06", "HL-06.name"]],
  ["دور کمر", ["MS-02"]],
  ["دور باسن", ["MS-03"]],
  ["ساعت خواب و بیداری", ["ON-15.sleep", "ON-15.wake"]],
  ["کیفیت خواب", ["ON-17"]],
  ["استرس (۰ تا ۱۰)", ["ON-18"]],
  ["علائم گوارشی و تکرار", ["NU-15", /^NU-15\.freq\./]],
  ["غذاهای تشدیدکننده", ["NU-16"]],
  ["اشتها و ولع", ["NU-17"]],
  ["کنترل غذاخوردن", ["NU-18"]],
  ["چالش‌ها", ["NU-19"]],
  ["غذاهای نامطلوب", ["NU-04"]],
  ["غذای بیرون", ["NU-10"]],
  ["چای و قهوه", ["NU-14"]],
  ["محدودیت حرکتی", ["TR-07", "TR-07.type", "TR-07.location", "TR-07.clinician"]],
  ["توانایی فعلی تمرین", ["TR-02"]],
  // C. every remaining answer, columns added 2026-12-16 (PM: all supplementary answers as separate fields)
  ["کد کشور تلفن", ["ON-06.iso"]],
  ["وزن پیش از بارداری", ["ON-10"]],
  ["وزن هدف: مطمئن نیستم", ["ON-12.unsure"]],
  ["هدف اصلی (فرم جدید)", ["ON-11"]],
  ["فعالیت روزانه (فرم جدید)", ["ON-13"]],
  ["مصرف دخانیات", ["ON-19"]],
  ["مصرف الکل", ["ON-20"]],
  ["چرخه قاعدگی", ["ON-21", "ON-21.note"]],
  ["الگوی غذایی", ["NU-01", "NU-01.other"]],
  ["سبک غذای محبوب", ["NU-05"]],
  ["نظر درباره مکمل", ["NU-21"]],
  ["حرکت‌های راحت‌تر", ["TR-01"]],
  ["روز تمرین در هفته", ["TR-03"]],
  ["زمان هر جلسه", ["TR-04"]],
  ["محل تمرین (فرم جدید)", ["TR-05"]],
  ["تجهیزات در دسترس", ["TR-06", "TR-06.other_name"]],
  ["بارداری / شیردهی (فرم جدید)", ["HL-03a", "HL-03b"]],
  ["اندازه‌گیری‌ها", ["MS-01"]],
  ["ارسال عکس", ["MS-04", "MS-04.ack"]],
  ["رضایت عکس سلولیت", ["MS-06.consent"]],
  ["دور گردن", ["MS-07.neck"]],
  ["دور شانه", ["MS-07.shoulder"]],
  ["دور سینه", ["MS-07.chest"]],
  ["دور بازو (آزاد)", ["MS-07.arm_relaxed"]],
  ["دور بازو (منقبض)", ["MS-07.arm_flexed"]],
  ["دور ران", ["MS-07.thigh"]],
  ["دور ساق", ["MS-07.calf"]],
  ["دور مچ دست", ["MS-07.wrist"]],
  ["تأیید صحت اطلاعات", ["CN-01"]],
  ["رضایت پردازش داده سلامت", ["CN-02"]],
  ["واکنش شدید به غذا", ["NU-02"]],
];

/** File answer key -> Notion `files` property (the three non-legacy ones are the additive schema). */
export const FILE_PROPERTY: Readonly<Record<string, string>> = {
  "MS-05.front": "عکس از جلو",
  "MS-05.back": "عکس از پشت",
  "MS-05.side": "عکس از پهلو - حالت خنثی",
  "MS-05.side_forward": "عکس از پهلو - دست‌ها رو به جلو",
  "MS-06.photo": "عکس ناحیه سلولیت", // D2: its own new property, NOT the legacy contracted/focused-cellulite one
  "TR-06.other_photo": "عکس وسیله (سایر)",
  "HL-09": "مدارک پزشکی ",
};

export const SYNC_STATUS = { pending: "Pending", partial: "Partial", complete: "Complete" } as const;
const RICH_TEXT_CHUNK = 2000;
const MAX_RICH_TEXT_ELEMENTS = 100;

export type NotionSubmission = {
  uniqueFormKey: string;
  scope: string;
  entitlements: readonly string[];
  answers: Readonly<Record<string, AnswerValue>>;
  submittedAt: string;
  files: ReadonlyArray<{ key: string; name: string; type: string; size: number; sha256: string }>;
  /** Deal id of the subject (used to read Product.Fitness). */
  dealId?: string | undefined;
  /** Product of the order item the form was for; the page then shows that product instead of the Deal's main one. */
  itemProductId?: string | undefined;
  /** Product.Fitness from the CRM (Normal | VIP | "VIP - Cellulite"), when resolved (D1: absent = `نوع فرم` stays empty). */
  productFitness?: string | null | undefined;
  /** The Deal's Product name from the CRM, for the legacy `عنوان محصول` column (absent = left empty). */
  productName?: string | null | undefined;
  /** Private WorkDrive folder permalink (staff-only link; never a public link). */
  workdriveLink?: string | undefined;
};

export type NotionPayload = {
  properties: Record<string, unknown>;
  /** The exact `S2F Supplementary Answers` text (also in `properties`, in chunks). */
  supplementary: string;
  files: Array<{ key: string; property: string; filename: string; type: string; size: number; sha256: string }>;
  /** Answer keys fully represented by a legacy property (all others are in the supplementary text). */
  represented: string[];
};

/**
 * Splits into elements of at most 2000 UTF-16 code units (Notion measures `text.content` in JavaScript string length, so a
 * character outside the BMP, e.g. a flag emoji, counts twice), never inside a surrogate pair; concatenating the elements gives
 * back the exact text. (2026-12-09: a 2000-code-point chunk holding the country flag was 2002 units -> Notion 400 validation_error.)
 */
export function richText(text: string): Array<{ type: "text"; text: { content: string } }> {
  const out: Array<{ type: "text"; text: { content: string } }> = [];
  let chunk = "";
  for (const cp of text) {
    if (chunk.length + cp.length > RICH_TEXT_CHUNK) {
      out.push({ type: "text", text: { content: chunk } });
      chunk = "";
    }
    chunk += cp;
  }
  if (chunk) out.push({ type: "text", text: { content: chunk } });
  if (out.length > MAX_RICH_TEXT_ELEMENTS) throw new Error("NOTION_TEXT_TOO_LONG");
  return out;
}
const rt = (text: string) => ({ rich_text: richText(text) });
const title = (text: string) => ({ title: richText(text) });

const optLabel = (key: string, code: unknown): string => {
  const o = (OPTS[key] ?? []).find((x) => x[0] === code);
  return o ? o[1] : String(code);
};
const labels = (key: string, v: unknown): string => (Array.isArray(v) ? v.map((c) => optLabel(key, c)).join("، ") : optLabel(key, v));
const str = (v: AnswerValue | undefined): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const has = (v: AnswerValue | undefined, code: string): boolean => Array.isArray(v) && v.includes(code);

/**
 * D6: the REAL submission instant as ISO-8601 with milliseconds and an explicit UTC offset (`+00:00`). No historical timezone is
 * assumed; the value parses back to exactly the same instant as the source timestamp.
 */
export function legacyZohoDate(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new Error("INVALID_SUBMITTED_AT");
  return new Date(t).toISOString().replace("Z", "+00:00");
}

/** Persian label of an answer key, including the dynamic NU-15 frequency and HL-04 name/dose keys (also used by the submission PDF). */
export const labelOf = (key: string): string => {
  if (LABELS[key]) return LABELS[key];
  let m = /^NU-15\.freq\.([a-z]+)$/.exec(key);
  if (m) return `تکرار ${optLabel("NU-15", m[1])}`;
  m = /^HL-04\.([a-z]+)\.(name|dose)$/.exec(key);
  if (m) return `${optLabel("HL-04", m[1])} — ${m[2] === "name" ? "نام" : "دوز"}`;
  return key;
};

const splitName = (full: string): { first: string; last: string } => {
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return { first: "", last: parts[0] ?? "" };
  return { first: parts[0] as string, last: parts.slice(1).join(" ") };
};

const FORM_TYPE: Record<string, string> = { Normal: "Normal", VIP: "VIP", "VIP - Cellulite": "VIP Cellulite" };

/**
 * Legacy (Zoho Forms) raw values of the Onboarding database. The team keeps copying rows from its "Copy - Paste" view into the
 * Requests database (PM 2026-12-10: the team flow does not change), and the formula columns of that view (` هدف اصلی (1)`,
 * `محل تمرین (1)`, `آمادگى جسمانی (1)`, `وسایل در خانه (1)`, `ترجیح غذاهایی ... (1)`, `جنسیت (1)`) only understand these English
 * values. Each value below is one that occurs in the legacy rows (or a pass-through Requests option). These answers are lossy
 * mappings, so the exact new answer is ALWAYS also kept in the supplementary text.
 */
export const LEGACY: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  // `3 - عضله سازی` is a Requests option; the formula's replaceAll passes it through unchanged.
  "ON-11": { lose: "Weight Reduction", muscle: "3 - عضله سازی", recomp: "3 - عضله سازی" }, // PM 2026-12-16: new-form muscle = 3 - عضله سازی in «درخواست ها» (old "Muscle Gain" = 1 - افزایش حجم)
  "ON-13": { sedentary: "Sedentary", light: "Lightly Active", moderate: "Moderately Active", high: "Very Active" },
  "TR-01": { basic: "Beginner", gym: "Intermediate", dynamic: "Advanced" },
  "TR-03": { "3": "2-3 times", "4": "4-5 times", "5": "4-5 times", "6+": "5+" },
  "TR-04": { "1": "1-2 hours", "1.5": "1-2 hours", "2": "1-2 hours", "2+": "2+" },
  "TR-05": { home: "Home or Private Gym", homegym: "Home or Private Gym", gym_basic: "Full Gym", gym_full: "Full Gym" },
  "TR-06": {
    none: "Body Weight", dumbbell: "Dumbbell", loop: "Stretch Band", band: "Resistance Band", barbell: "Barbell/EZ Barbell",
    medball: "Medicine Ball", trx: "TRX", bike: "Exercise Bike", treadmill: "Treadmill", kettlebell: "Kettlebell",
    pullup: "Horizontal Bar", wheel: "Wheel Roller", swiss: "Stability Ball", rope: "Rope", step: "Step", foam: "Foam Roller",
    bench: "Bench",
  },
  "NU-05": {
    any: "No Preference",
    iranian: "Traditional Iranian cuisine (such as Ghormeh Sabzi, Gheymeh, Kebab, Zereshk Polo, and various mixed rice dishes)",
    intl: "International cuisine (such as grilled foods, steak, pasta, seafood, various salads, burgers, and sandwiches)",
  },
  "NU-21": { open: "Yes", minimal: "Yes", no: "No", unsure: "Not sure" }, // unsure added 2026-12-16: one column per question for the copy into «درخواست ها»
  "HL-03a": { no: "None", pregnant: "Pregnant", breastfeeding: "Breastfeeding" },
};
const legacy = (key: string, code: unknown): string | undefined => (typeof code === "string" ? LEGACY[key]?.[code] : undefined);

export function buildNotionPayload(sub: NotionSubmission): NotionPayload {
  const a = sub.answers;
  const props: Record<string, unknown> = {};
  /** Answer keys whose content is fully and exactly represented by a legacy property. */
  const full = new Set<string>();
  const put = (name: string, value: unknown, ...keys: string[]) => {
    props[name] = value;
    for (const k of keys) full.add(k);
  };

  // --- identity (ON)
  const name = str(a["ON-01"]);
  if (name) {
    const { first, last } = splitName(name);
    if (first) props[NP.firstName] = rt(first);
    props[NP.lastName] = title(last); // title is mandatory; a single word is the last name
    full.add("ON-01");
  }
  if (str(a["ON-02"])) {
    put(NP.birth, rt(str(a["ON-02"])), "ON-02");
    const age = ageOn(str(a["ON-02"]), new Date(sub.submittedAt));
    if (Number.isFinite(age)) props[NP.age] = rt(String(age)); // derived from ON-02, which stays complete above
  }
  const country = byIso(str(a["ON-04"]));
  if (country) put(NP.country, rt(country.fa), "ON-04");
  if (str(a["ON-05"])) put(NP.city, rt(str(a["ON-05"])), "ON-05");
  if (str(a["ON-06.cc"]) && str(a["ON-06.n"])) put(NP.phone, { phone_number: `${str(a["ON-06.cc"])}${str(a["ON-06.n"])}` }, "ON-06.cc", "ON-06.n");
  if (str(a["ON-07"])) put(NP.email, { email: str(a["ON-07"]) }, "ON-07");
  if (a["ON-08"] !== undefined) put(NP.height, rt(str(a["ON-08"])), "ON-08");
  if (a["ON-09.kg"] !== undefined) put(NP.weight, rt(str(a["ON-09.kg"])), "ON-09.kg");
  if (typeof a["ON-12.kg"] === "number") put(NP.goalWeight, { number: a["ON-12.kg"] }, "ON-12.kg");
  if (a["ON-03"] === "female" || a["ON-03"] === "male") put(NP.gender, rt(a["ON-03"] === "female" ? "Female" : "Male"), "ON-03");
  // Legacy-format values (see LEGACY): written for the Copy - Paste formulas, never marked as fully represented.
  const setLegacy = (prop: string, key: string) => {
    const v = legacy(key, a[key]);
    if (v) props[prop] = rt(v);
  };
  setLegacy(NP.mainGoal, "ON-11");
  setLegacy(NP.dailyActivity, "ON-13");
  // D5: the new stress question is 0..10, the legacy `استرس` is 1..5 text: not equivalent -> supplementary only (ON-18).
  // ON-027 (PM 2026-12-16): a "yes" fills the legacy referral columns the `دوستان و آشنایان` formula reads ("Friends and Family"
  // + the referrer name, as in the legacy rows). A "no" does not tell the channel, so both stay empty. ON-027.phone: its own phone column (D3 amended 2026-12-16; never in the CRM).
  if (a["ON-027"] === "yes" && str(a["ON-027.name"])) {
    put(NP.referralChannel, rt("Friends and Family"), "ON-027");
    put(NP.referralFriends, rt(str(a["ON-027.name"])), "ON-027.name");
  }
  if (a["ON-027"] === "yes" && str(a["ON-027.phone"])) put(NP.referralPhone, { phone_number: str(a["ON-027.phone"]) }, "ON-027.phone");
  if (a["CN-03"] === true) put(NP.terms, rt("Agreed"), "CN-03");
  if (str(a["ON-19.detail"])) put(NP.smoking, rt(str(a["ON-19.detail"])), "ON-19.detail");
  if (str(a["ON-20.detail"])) {
    // The legacy database carries the alcohol note in BOTH twin properties with identical values: mirror it.
    put(NP.alcoholA, rt(str(a["ON-20.detail"])), "ON-20.detail");
    props[NP.alcoholB] = rt(str(a["ON-20.detail"]));
  }

  // --- nutrition (NU)
  if (a["NU-03"] !== undefined || a["NU-03.other"] !== undefined) {
    const parts = [a["NU-03"] !== undefined ? labels("NU-03", a["NU-03"]) : "", str(a["NU-03.other"])].filter(Boolean);
    if (parts.length) put(NP.allergy, rt(parts.join(" — ")), "NU-03", "NU-03.other");
  }
  if (str(a["NU-06.breakfast"])) put(NP.breakfast, rt(str(a["NU-06.breakfast"])), "NU-06.breakfast");
  if (str(a["NU-06.snacks"])) put(NP.snack, rt(str(a["NU-06.snacks"])), "NU-06.snacks");
  if (str(a["NU-06.lunch"]) && str(a["NU-06.dinner"])) put(NP.mainMeals, rt(`ناهار: ${str(a["NU-06.lunch"])}\nشام: ${str(a["NU-06.dinner"])}`), "NU-06.lunch", "NU-06.dinner");
  if (str(a["NU-13"])) put(NP.water, rt(optLabel("NU-13", a["NU-13"])), "NU-13");
  setLegacy(NP.supplementWish, "NU-21"); // "unsure" has no legacy value: stays empty, the answer is in the supplementary text
  setLegacy(NP.foodPreference, "NU-05");
  // D4: every NU-01 answer stays in the supplementary answers (the legacy diet-type select is never written).

  // --- training (TR)
  setLegacy(NP.trainingPlace, "TR-05");
  setLegacy(NP.trainingDays, "TR-03");
  setLegacy(NP.trainingDuration, "TR-04");
  setLegacy(NP.fitness, "TR-01");
  if (Array.isArray(a["TR-06"])) {
    // English names as in the legacy rows ("Body Weight, Dumbbell, ..."); the formula matches keywords. The free-text "other"
    // name is NOT added here (it could match a keyword by accident); it stays in the supplementary text.
    const names = (a["TR-06"] as unknown[]).map((c) => legacy("TR-06", c)).filter((x): x is string => !!x);
    if (names.length) props[NP.homeEquipment] = rt(names.join(", "));
  }

  // --- health (HL): HL-02 is ALWAYS kept in the supplementary text too (it is only partly represented below)
  setLegacy(NP.pregnancy, "HL-03a");
  // PM 2026-12-16: the team copies one column per question into «درخواست ها», so the child age joins the legacy pregnancy value.
  if (a["HL-03a"] === "breastfeeding" && a["HL-03b"] !== undefined && a["HL-03b"] !== "") props[NP.pregnancy] = rt(`Breastfeeding - ${formatValue("HL-03b", a["HL-03b"])}`);
  const hl02 = a["HL-02"];
  if (Array.isArray(hl02)) {
    if (has(hl02, "heart")) props[NP.heart] = rt("بله");
    if (has(hl02, "liver")) props[NP.liver] = rt("بله");
    if (has(hl02, "lipid")) props[NP.lipid] = rt("بله");
    if (has(hl02, "gi")) props[NP.gi] = rt("بله");
    // D3: thyroid / diabetes / insulin answers stay in HL-02 of the supplementary text; the legacy hormonal property is never written.
  }

  // --- form type (D1): ONLY from the Product.Fitness read from the CRM (Normal | VIP | "VIP - Cellulite"); never inferred from the
  // scope or the entitlements; absent or unknown = left empty (nutrition-only products have no value).
  const formType = sub.productFitness ? FORM_TYPE[sub.productFitness] : undefined;
  if (formType) props[NP.formType] = { select: { name: formType } };
  if (sub.productName && sub.productName.trim()) props[NP.productTitle] = rt(sub.productName.trim().slice(0, 300));

  props[NP.zohoDate] = rt(legacyZohoDate(sub.submittedAt));
  props[NP.key] = rt(sub.uniqueFormKey);
  props[NP.status] = { select: { name: SYNC_STATUS.pending } };
  if (sub.workdriveLink) props[NP.link] = { url: sub.workdriveLink };

  // --- detail columns (copies; the answers also stay in the supplementary text)
  const answered = (k: string) => {
    const v = a[k];
    return v !== undefined && v !== null && !(typeof v === "string" && !v.trim()) && !(Array.isArray(v) && !v.length);
  };
  for (const [column, spec] of DETAIL_COLUMNS) {
    const keys: string[] = [];
    for (const s of spec) {
      if (typeof s === "string") { if (answered(s) && !keys.includes(s)) keys.push(s); }
      else for (const k of Object.keys(a).filter((k) => s.test(k)).sort()) if (answered(k) && !keys.includes(k)) keys.push(k);
    }
    if (!keys.length) continue;
    const text = keys.length === 1 && keys[0] === spec[0]
      ? formatValue(keys[0]!, a[keys[0]!] as AnswerValue)
      : keys.map((k) => `${labelOf(k)}: ${formatValue(k, a[k] as AnswerValue)}`).join("\n");
    if (text.trim()) props[column] = rt(text);
  }

  // --- supplementary: every answer that is not fully represented above, in form order (QUESTION_ORDER), one line each
  //     (except NEVER_IN_NOTION keys, currently none).
  const fileKeys = new Set(Object.keys(FILE_PROPERTY));
  const lines = [`[S2F] form=onboarding scope=${sub.scope} entitlements=${sub.entitlements.join(",") || "-"} submitted_at=${sub.submittedAt}`];
  for (const key of formOrder(Object.keys(a))) {
    if (full.has(key) || fileKeys.has(key) || key.startsWith("__") || NEVER_IN_NOTION.has(key)) continue;
    const v = a[key] as AnswerValue;
    lines.push(`${key} | ${labelOf(key)}: ${formatValue(key, v)}`);
  }
  // The full name is kept verbatim as well (the first/last split above is a presentation choice, not a loss).
  if (name) lines.splice(1, 0, `ON-01 | ${LABELS["ON-01"]}: ${name}`);
  const supplementary = lines.join("\n");
  props[NP.supplementary] = rt(supplementary);

  const files = sub.files.flatMap((f) => {
    const property = FILE_PROPERTY[f.key];
    if (!property) return [];
    const ext = f.type === "application/pdf" ? "pdf" : f.type === "image/png" ? "png" : "jpg";
    return [{ key: f.key, property, filename: `${f.key.replace(/[^A-Za-z0-9_.-]/g, "_")}-${f.sha256.slice(0, 8)}.${ext}`, type: f.type, size: f.size, sha256: f.sha256 }];
  });
  return { properties: props, supplementary, files, represented: [...full].sort() };
}
