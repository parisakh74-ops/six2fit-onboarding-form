/**
 * Support channel shown on the success screen (call to action: tell the 6toFit team the form is done).
 * Only an https://t.me/<handle> address is accepted; anything else hides the button instead of linking elsewhere.
 */
export const SUPPORT_TELEGRAM_URL = "https://t.me/six2fit_support";

export const SUPPORT_TELEGRAM_CTA_TEXT = "از طریق تلگرام زیر به تیم 6toFit اطلاع بده که فرمت رو پر کردی.";

export function supportTelegramHref(url: string = SUPPORT_TELEGRAM_URL): string | null {
  return /^https:\/\/t\.me\/[A-Za-z0-9_]{5,32}\/?$/.test(url) ? url : null;
}
