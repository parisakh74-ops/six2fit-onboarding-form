import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { LABELS, OPTS, formatValue } from "./data";
import { EN } from "./i18n-en";
import { displayValue, num, parseLang, setLang, t, tOpts } from "./i18n";
import { englishUiOn } from "@/server/onboarding/links/runtime";

const UI_FILES = ["src/components/onboarding/steps.tsx", "src/components/onboarding/fields.tsx", "src/components/onboarding/shell.tsx", "src/routes/index.tsx"];

afterEach(() => setLang("fa"));

describe("English copy coverage", () => {
  it("translates every option label and description", () => {
    const missing = Object.values(OPTS).flat().flatMap((o) => o.slice(1)).filter((s) => !EN[s]);
    expect(missing).toEqual([]);
  });
  it("translates every review label", () => {
    expect(Object.values(LABELS).filter((s) => !EN[s])).toEqual([]);
  });
  it("translates every t(\"...\") literal in the form UI", () => {
    const missing = UI_FILES.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\btr?\("([^"]+)"\)/g)].map((m) => m[1]!)).filter((s) => !EN[s]);
    expect(missing).toEqual([]);
  });
  it("leaves no Persian text outside t() or a Persian-only branch in the form UI", () => {
    const left = UI_FILES.flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => [f, i + 1, l] as const))
      .filter(([, , l]) => /[\u0600-\u06FF]/.test(l.replace(/\btr?\("[^"]*"\)/g, "").replace(/\[٫,\]/g, "")))
      .filter(([, , l]) => !/isEn\(\) \?/.test(l));
    expect(left.map(([f, n]) => `${f}:${n}`)).toEqual([]);
  });
  it("has no Persian left in English values", () => {
    expect(Object.entries(EN).filter(([, v]) => /[\u0600-\u06FF]/.test(v))).toEqual([]);
  });
});

describe("language switch", () => {
  it("only ?lang=en selects English", () => {
    expect(parseLang("en")).toBe("en");
    expect(parseLang("fa")).toBe("fa");
    expect(parseLang(undefined)).toBe("fa");
    expect(parseLang("EN")).toBe("fa");
  });
  it("is a no-op in Persian", () => {
    expect(t("مطمئن نیستم")).toBe("مطمئن نیستم");
    expect(tOpts(OPTS["ON-03"]!)).toBe(OPTS["ON-03"]);
    expect(num(12)).toBe((12).toLocaleString("fa"));
  });
  it("translates text and keeps answer codes in English", () => {
    setLang("en");
    expect(t("مطمئن نیستم")).toBe("I'm not sure");
    expect(tOpts(OPTS["ON-03"]!)).toEqual([["female", "Female"], ["male", "Male"]]);
    expect(num(12)).toBe("12");
  });
  it("review values are English in English mode and unchanged (Persian) for staff otherwise", () => {
    expect(displayValue("NU-19", ["time", "cost"], formatValue)).toBe(formatValue("NU-19", ["time", "cost"]));
    setLang("en");
    expect(displayValue("NU-19", ["time", "cost"], formatValue)).toBe("Lack of time, Cost");
    expect(displayValue("CN-01", true, formatValue)).toBe("Yes");
    expect(displayValue("ON-04", "CA", formatValue)).toContain("Canada");
    expect(formatValue("NU-19", ["time"])).toBe("کمبود وقت");
  });
});

describe("SIX2FIT_ENGLISH_UI", () => {
  it("is off unless set to on", () => {
    expect(englishUiOn({})).toBe(false);
    expect(englishUiOn({ SIX2FIT_ENGLISH_UI: "off" })).toBe(false);
    expect(englishUiOn({ SIX2FIT_ENGLISH_UI: " ON " })).toBe(true);
  });
});
