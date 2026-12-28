# Onboarding form - handoff (current state)

Last updated: 2026-12-28, from the 2026-12-22 handoff and the launch report. No onboarding work was recorded between
2026-12-22 and this date; **confirm the live build on the host before the next deploy**.
Update this file at every pause and after every deploy. Older, more detailed records are in the CRM repository:
`docs/forms-launch/ONBOARDING-SESSION-HANDOFF-2026-12-22.md` and `ONBOARDING-LAUNCH-REPORT-2026-12-16.md`.

## Live now
- **Production:** `onboarding.6tofit.com`, build **e696476** since 2026-12-22 11:10 UTC, entry `index-Zw1gnGTX.js`.
  Persian and English (`.htaccess` has `SetEnv SIX2FIT_ENGLISH_UI on` since 2026-12-20).
- **Staging:** `onboarding-staging.6tofit.com`, same build, Zoho Sandbox, Notion test database, sync on.
- **Git:** the live code is e696476. The branch `work/onboarding-d3-controls` is the same
  commit. `main` = `origin/main` = 087c498 since 2026-12-28: e696476 plus the project setup (docs and settings only, no
  code difference from the live build).
- **Zoho Production:** kill switch `s2f_new_onboarding_enabled` = `true` since 2026-12-16; senders
  `send_onboarding_form_v2` and `requestformondeal1` write both links, `First_Request` and `Request_Form_Sent_At` (UTC).
- **Cron on the host:** the two Notion reconcile jobs (Production, Staging). No one-shot deploy job should exist.
- Tests at cdf8ce3: 612 passed, 13 skipped; `tsc` clean.

## Verified
- Launch day: PM test form end to end in Production (one Request, Notion page Complete, WorkDrive folder with files
  and PDFs).
- By 2026-12-19: 12 real new-form sends (8 completed); `First_Request` = true seen on a real Deal.
- Goal weight end to end on Staging (Zoho `Goal_Weight`, Notion «وزن هدف - دلخواه»).
- Refused-field display and log on Staging in a browser; Production deploy checked by assets and page load.

## Not verified yet (check on real Production records, read-only, counts only)
1. English email button opens `?lang=en`; Persian button opens the Persian form.
2. Create Form by an agent fills both `Persian_Form_Link` and `English_Form_Link`.
3. Goal weight from a real form on 121cf8d or later lands in Zoho and Notion.
4. `Request_Form_Sent_At` equals the Deal's modified time on sends after the 2026-12-19 fix.
5. A real refused submission appears in `~/onboarding-prod/stderr.log` as `onboarding.rejected.invalid_payload`.

## Open items
1. **CA Dev:** function `Send_Onboarding_Form` (id 1437139000000028060) still holds a test copy. The original is in
   Chrome localStorage of the crmsandbox origin, key `s2f_bak_send_onboarding_form_20261219`. Restore it when Chrome is
   signed in to CA Dev. The send rule is inactive there, so nothing is affected meanwhile.
2. **PM:** delete test Deal 6067417000138817024 in Production with its Request, Notion page and WorkDrive folder
   (reminders with the old link go to the PM's email until then).
3. **PM:** remove `SIX2FIT_STAGING_TOKEN_SECRET` from Staging (release step B10).
4. **PM decision:** access of the operations team to the WorkDrive folder and the View Documents button.
5. Optional, needs the PM: remove the old Request Form button; backfill the PM's test Notion page.
6. Keep the Notion test database in step with `src/server/onboarding/notion/test-db-schema.ts`.
7. Local leftovers: packages are in `C:\Users\six2fit21\Six2Fit-Release\`. The setup worktree
   `six2fit-onboarding-form-claude` was removed on 2026-12-28; the branch `work/claude-project-setup` still exists
   locally and on origin and equals an ancestor of `main`.

## Claude Code project (set up 2026-12-28)
- This repository is meant to be the Claude Code project "Onboarding Form" in the PM's desktop app (the PM creates it;
  not confirmed created at the time of writing).
- Browser JavaScript approval is not in `.claude/settings.json` on purpose; the PM grants it in the app.
- Sister project: the consult form (`D:\6ToFit-Projects\six2fit-consult-form`, same `docs/claude/` layout).

## Waiting for deploy: birth date month names (2026-12-28)
- Branch `claude/project-thread-fcxr4v` (cloud session), on top of bb6ddaf: the month list of the birth date question
  (ON-02) shows English names (January ... December) in the Persian form too. The saved value (`YYYY-MM-DD`) is unchanged,
  so Zoho, Notion and the PDF are not affected. 615 tests passed, 12 skipped; `tsc` clean; seen in a local browser with
  synthetic data. **Not on Staging or Production yet.**
- The old Zoho form told customers to convert their Persian birth date at `https://www.time.ir` (converter on its home
  page). The new form has no such link; adding one is the PM's decision.

## Rollback (Production)
| To undo | Do |
| --- | --- |
| The whole new form | Zoho org variable `s2f_new_onboarding_enabled` = `false` (immediate; customers get the old form link) |
| Build e696476 | Restore `~/s2f-backups/onboarding-prod-output-pre-e696476` (= 121cf8d), restart |
| Build 121cf8d | Restore `~/s2f-backups/onboarding-prod-output-pre-121cf8d` (= 753f414), restart |
| English | Remove the `SetEnv SIX2FIT_ENGLISH_UI on` line (backup `~/s2f-backups/htaccess.onboarding-prod-pre-english-20261220`), restart; restore `send_onboarding_form_v2` from its Revisions tab |
| A Zoho function edit | The function's Revisions tab |
| The Notion page layout | `evidence/notion-onboarding-page-layout-before-2026-12-16.json` in the CRM repository |

Restart = TERM to the app's worker through a one-shot cron script (`SYSTEM.md`, section 7). Never use "Terminate host
processes".
