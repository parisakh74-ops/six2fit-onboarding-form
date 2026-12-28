import { afterEach, describe, it, expect } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { setLang } from "@/lib/onboarding/i18n";
import { ageOn, BirthDateField, daysInMonth } from "@/components/onboarding/fields";
describe("birth date", () => {
  it("Feb has 29 days in leap years only", () => { expect(daysInMonth(2024, 2)).toBe(29); expect(daysInMonth(2023, 2)).toBe(28); expect(daysInMonth(1900, 2)).toBe(28); });
  it("age is calendar-exact", () => { const now = new Date(2026, 9, 10); expect(ageOn("2012-10-10", now)).toBe(14); expect(ageOn("2012-10-11", now)).toBe(13); });
  it("rejects impossible dates", () => { expect(ageOn("2023-02-29")).toBeNaN(); });
});

describe("birth date month names", () => {
  afterEach(() => { cleanup(); setLang("fa"); });
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  it.each([["fa", "ماه"], ["en", "Month"]] as const)("are English in the %s form and still save the ISO date", (lang, label) => {
    setLang(lang);
    let saved = "";
    render(<BirthDateField value="1990-05-17" onChange={(v) => { saved = v; }} />);
    const month = screen.getByLabelText(label) as HTMLSelectElement;
    expect([...month.options].slice(1).map((o) => o.text)).toEqual(MONTHS);
    expect(month.selectedOptions[0]!.text).toBe("May");
    fireEvent.change(month, { target: { value: "3" } });
    expect(saved).toBe("1990-03-17");
  });
});

describe("Persian-to-Gregorian converter link", () => {
  afterEach(() => { cleanup(); setLang("fa"); });
  it("opens time.ir in a new tab in the Persian form", () => {
    render(<BirthDateField onChange={() => {}} />);
    const link = screen.getByRole("link", { name: /شمسی به میلادی/ });
    expect(link.getAttribute("href")).toBe("https://www.time.ir");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });
  it("is not shown in the English form", () => {
    setLang("en");
    render(<BirthDateField onChange={() => {}} />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
