import type { IssuedLinkRecord, SubmissionStatusReader } from "./types";

/**
 * Daily COUNTS-ONLY report of the onboarding link registry (D-3 e). No Deal id, token, name, e-mail or phone leaves this
 * function: only numbers. `unresolved` > 0 or `submittedWithoutIssued` style anomalies are what the owner must look at.
 */
export type DailyLinkReport = {
  generated_at: string;
  window_days: number;
  deals_with_links: number;
  links_issued_last_24h: number;
  links_issued_in_window: number;
  /** Latest link of each Deal, and of each add-on item with its own form, by state. */
  latest: { active: number; expired: number; submitted: number; unresolved: number };
  /** Deals whose registry could not be read (a non-zero value is an alert). */
  unreadable_deals: number;
};

export type DailyReportSource = {
  listDealIds(): Promise<string[]>;
  history(dealId: string, slot?: string): Promise<IssuedLinkRecord[]>;
  /** Add-on items with their own link sequence. Absent = none. */
  listItemLinks?(): Promise<Array<{ dealId: string; slot: string }>>;
};

export async function buildDailyLinkReport(source: DailyReportSource, submissions: SubmissionStatusReader, nowMs: number, windowDays = 25): Promise<DailyLinkReport> {
  const nowS = Math.floor(nowMs / 1000);
  const report: DailyLinkReport = {
    generated_at: new Date(nowMs).toISOString(),
    window_days: windowDays,
    deals_with_links: 0,
    links_issued_last_24h: 0,
    links_issued_in_window: 0,
    latest: { active: 0, expired: 0, submitted: 0, unresolved: 0 },
    unreadable_deals: 0,
  };
  const sequences: Array<{ dealId: string; slot?: string }> = [...(await source.listDealIds()).map((dealId) => ({ dealId })), ...((await source.listItemLinks?.()) ?? [])];
  const dealsWithLinks = new Set<string>();
  for (const { dealId, slot } of sequences) {
    let history: IssuedLinkRecord[];
    try {
      history = await source.history(dealId, slot);
    } catch {
      report.unreadable_deals += 1;
      continue;
    }
    if (history.length === 0) continue;
    dealsWithLinks.add(dealId);
    report.deals_with_links = dealsWithLinks.size;
    for (const r of history) {
      if (nowS - r.iat <= 86_400) report.links_issued_last_24h += 1;
      if (nowS - r.iat <= windowDays * 86_400) report.links_issued_in_window += 1;
    }
    const latest = history[0] as IssuedLinkRecord;
    let state: "none" | "submitted" | "unresolved";
    try {
      state = await submissions.statusFor(latest);
    } catch {
      report.unreadable_deals += 1;
      continue;
    }
    if (state === "submitted") report.latest.submitted += 1;
    else if (state === "unresolved") report.latest.unresolved += 1;
    else if (latest.exp > nowS) report.latest.active += 1;
    else report.latest.expired += 1;
  }
  return report;
}
