import { describe, expect, it } from "vitest";
import { SUPPORT_TELEGRAM_CTA_TEXT, supportTelegramHref } from "./support";

describe("success-screen Telegram call to action", () => {
  it("accepts only an https t.me handle", () => {
    expect(supportTelegramHref("https://t.me/sixtofit_support")).toBe("https://t.me/sixtofit_support");
    expect(supportTelegramHref("")).toBeNull();
    expect(supportTelegramHref("http://t.me/sixtofit_support")).toBeNull();
    expect(supportTelegramHref("https://evil.example/t.me/x")).toBeNull();
    expect(supportTelegramHref("javascript:alert(1)")).toBeNull();
  });
  it("uses the 6toFit brand name in the text", () => {
    expect(SUPPORT_TELEGRAM_CTA_TEXT).toContain("6toFit");
    expect(SUPPORT_TELEGRAM_CTA_TEXT).not.toContain("Six2Fit");
  });
});

describe("configured support channel", () => {
  it("is a valid t.me address, so the button is shown", () => {
    expect(supportTelegramHref()).toBe("https://t.me/six2fit_support");
  });
});
