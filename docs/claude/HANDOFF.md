# Onboarding form - handoff (current state)

Last updated: 2026-12-29, after deploying ae7b763 (next-cycle links, BL-018) to Staging and Production.
Update this file at every pause and after every deploy. Older, more detailed records are in the CRM repository:
`docs/forms-launch/ONBOARDING-SESSION-HANDOFF-2026-12-22.md` and `ONBOARDING-LAUNCH-REPORT-2026-12-16.md`.

## Live now
- **Production:** `onboarding.6tofit.com`, build **ff2afe1** since 2026-12-28 14:11 UTC, entry `index-CEudZrds.js`.
  Persian and English (`.htaccess` has `SetEnv SIX2FIT_ENGLISH_UI on` since 2026-12-20).
- **Staging:** `onboarding-staging.6tofit.com`, same build, Zoho Sandbox, Notion test database, sync on.
- **Git:** the live code is ff2afe1 on branch `claude/project-thread-fcxr4v` (e696476 plus the project setup docs and the
  birth date change). `main` = bb6ddaf until the PM merges that branch (ff-only).
- **Zoho Production:** kill switch `s2f_new_onboarding_enabled` = `true` since 2026-12-16; senders
  `send_onboarding_form_v2` and `requestformondeal1` write both links, `First_Request` and `Request_Form_Sent_At` (UTC).
- **Cron on the host:** the two Notion reconcile jobs (Production, Staging). No one-shot deploy job should exist.
- Tests at ff2afe1: 617 passed, 12 skipped; `tsc` clean.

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

## Next-cycle links (BL-018): LIVE in Production since 2026-12-29 09:57 UTC (PM approved in chat)
- Production: build **ae7b763** (branch `work/renewal-cycle-links`, entry `index-XX7dWYLi.js`; this replaces the build named
  under "Live now"), same package as Staging. Production `requestformondeal1` has the `renewal` line since about 10:00 UTC.
- Checked after deploy: all 24 assets 200, live entry file equals the local build, Persian and `?lang=en` 200, an invalid
  link 401, an unsigned issuer call 401, function reloaded with the line and 0 errors. **Not checked in Production:** a
  real Create Form click (first cycle or next cycle); watch the next real one.
- `main` on origin = 4f7642a since 2026-12-29 (fast-forward, PM asked in chat); later handoff notes follow on `main`. The local checkout `six2fit-onboarding-form` was not touched and is behind origin.
- **Problem:** the issuer refused every new link once the Deal's latest link was submitted, so Create Form could not give
  a customer the form of the next month. First affected Production Deal: 2027-01-13 (25 days after 2026-12-19).
- **Change:** the issuer request accepts an optional `"renewal": true`. With it, a submitted link no longer blocks when all
  hold: Deal guards on, not a Consultation, our ledger settled the submission at least the guard window (25 days) ago,
  the newest completed Request in Zoho is at least as old, `Remaining_Pacakge` > 0. The new link has its own id, so it
  gives its own Request; the submitted link stays closed.
- **Without `renewal` nothing changes.** `send_onboarding_form_v2` must NOT send it: that rule can run again on an
  ordinary Deal edit and would e-mail customers a next-cycle form.
- **Deploy order:** server build first, then `payload.put("renewal",true);` after the `deal_id` line in
  `requestformondeal1`. The old server answers 400 to the extra key, so never the other way round. Rollback in reverse.
- **Staging test 2026-12-29 (build ae7b763, package SHA-256 ea851d29...99d82, synthetic Deal 6223361000127334002 in CA Dev):**
  PASS. Old Create Form source (no `renewal`) on a Deal submitted 21 days earlier, window set to 20 days: refused "already
  submitted". With the `renewal` line: new link issued (registry g2, new id); second click wrote no third link; the link
  opened the form; a synthetic submission was stored (Requests of the Deal 8 -> 9); the same submission again was
  deduplicated; reopening the link answers ALREADY_SUBMITTED; Create Form right after is refused again.
- Not checked: the Notion test page and WorkDrive folder of that submission; `send_onboarding_form_v2` itself (the
  no-`renewal` request was exercised through the old Create Form source instead).
- **Left as found:** Staging guard window back to the default (`.htaccess` equals `htaccess.onboarding-staging-pre-bl018`),
  one-shot cron lines removed (4 standing jobs), CA Dev kill switch `false`. **Left changed:** CA Dev `requestformondeal1`
  now has the `renewal` line (previous source in its Revisions tab); Staging runs ae7b763 (rollback:
  `onboarding-staging-output-pre-ae7b763`).

## Links per order item (P2 to P4): ON STAGING since 2026-12-30 11:41 UTC, not in Production
- Branch `work/item-form-links` (from `main` 2cb84da). Only for 6tofit.com orders, whose Deal has rows in `Order_Items`. Each row
  with its own form gets its own link, question set and Request; the Request carries that row's product (`Product`), and so do the
  WorkDrive document and the Notion page title. Rules: `links/order-items.ts`; contract: `CREATE_FORM_BUTTON_CONTRACT.md` section 3.
- Off unless `SIX2FIT_ORDER_ITEMS=on`. Off = the new CRM fields are never read. On = a Deal without rows takes the old path unchanged.
- Verified with mocks only: 643 tests passed, 13 skipped; `tsc` clean. No existing test was changed.
- **Not verified live:** that `GET /Deals/{id}?fields=id,Order_Items` returns the subform (Zoho's docs do not say so clearly; an answer
  without it is an error, never "no rows"); that the reader grant may read those Product fields; writing `Product` on a Request.
- **CA Dev prepared 2026-12-30 (PM approved in chat).** Already there: the `Order_Items` subform (`Item_Product`, `Quantity`,
  `Unit_Price_USD`, `Item_Role`) and `Requests.Product`. Added: `Order_Items.Cancelled`; Products `Requires_Onboarding_Form`,
  `Form_Type`, `Service_Type`; products S2F-TEST Item Combo 3M (6223361000129227060), Snack (6223361000129227061), Cellulite 3M
  (6223361000129227062). Read back through the API. Not added: the per-item cycle, link and status columns (the form server does not
  read them). Rollback: delete the three products and the four fields.
- Seen in CA Dev with the browser session (not the reader grant): `GET /Deals/{id}?fields=id,Order_Items` returns the key, `null` on a
  Deal without rows. With rows it returns
  them (seen on the test Deal below).
- **Staging (PM approved 2026-12-30):** runs **e7e71ce**, entry `index-CSy-jUjZ.js`, package SHA-256 da62f889...930a. `.htaccess` got
  `SIX2FIT_ORDER_ITEMS on` and the test Combo product in `SIX2FIT_PRODUCT_SCOPE_MAP`; nothing else changed. Checked: 24 assets 200, entry
  file equals the local build, Persian and `?lang=en` 200, unsigned issuer call 401, 4 standing cron jobs, Production entry unchanged.
  Rollback: `onboarding-staging-output-pre-e7e71ce` and `htaccess.onboarding-staging-pre-e7e71ce` in `~/s2f-backups`.
- A single 5 MB upload to the host was cut off after about 3 minutes; 12 parts (`onboarding-staging-e7e71ce.tgz.p00` to `.p11`, can be
  deleted) joined by the deploy script worked.
- **Staging test 2026-12-30: PASS** (synthetic Deal 6223361000129227068 in CA Dev, Combo 3 months + Snack). Create Form gave a Combo
  link (product Combo) and a second, separate Snack link (scope Training, product Snack). The Combo form has 8 steps, the Snack form 7,
  without nutrition. Both were submitted with fictional answers: Req-01120321 with `Product` = Combo and Req-01120322 with
  `Product` = Snack, nutrition fields empty on the Snack one. Reopening either link answers ALREADY_SUBMITTED. Pages for both exist in
  the Notion test database; the Snack one was opened: product title Snack, sync status Complete, WorkDrive link present.
- How it was tested: the current Create Form button does not send `item_product_id`, so for the Snack link the Combo row was ticked
  Cancelled and then restored. The answers were posted to the form's submit address, not typed in the page; no photos or files.
- **Not tested live:** submitting a Combo + Cellulite form, opening a link after its item is cancelled, next cycle per item, file uploads, the
  automatic e-mail sender. The Combo Notion page and the WorkDrive folders were not opened.
- Kill switch: turned on 3 times for the Create Form clicks (PM approved), `false` after each, read back. The first click was refused
  because the Deal had no sales fields. Left in CA Dev: the test Contact, Deal, two Requests, WorkDrive folders and Notion test pages.
- **Create Form in CA Dev asks per item since 2026-12-30** (PM approved, CA Dev only): one click requests a link with `item_product_id`
  for every item with a form and writes it in that `Order_Items` row; Combo + Cellulite share one link (425 of 450 characters). Tested
  live, including the request that names the item, a cancelled item and a Deal without items. Source and results: orders repository,
  `plan/CREATE-FORM-ITEMS-001_button_plan.md`. Production `requestformondeal1` is unchanged. CA Dev `Send_Onboarding_Form` sends one e-mail with all item links since
  2026-12-30 (`plan/ORDER-EMAIL-001_automatic_email_plan.md` there; tested
  with the saved function and once through the send rule, which is off again); Production `send_onboarding_form_v2` is still per Deal.
- Before switching on: the 2027 main product ids in `SIX2FIT_PRODUCT_SCOPE_MAP` (Snack and Cellulite come from `Form_Type`, not the map),
  and the Zoho callers must send `item_product_id` and write the link to every row in `covers_product_ids`.
- **Second Request of a shared Combo + Cellulite form (P5), 2026-12-30, PM approved, CA Dev only:** commit 30ae821 writes
  `Covers_Cellulite` on the main Request and shows both product names in the Notion product column (PM decision: one page). A rule in CA Dev
  then makes the Cellulite Request. Tested there with Requests made in CRM, not with a real form; **30ae821 is not on Staging**.
  Staging suppresses CRM rules, so the rule will not start from it. The field is not in `requests-fields.production.ts`, so
  Production drops it. Results and limits: orders repository, `plan/CELLULITE-REQUEST-001_second_request_plan.md`.
- Known limits: a link of a cancelled item answers 403 (keeping its answers is P8). Rollback after links were sent: with the switch off, item links answer 503 until it is on again; an older build refuses
  Snack links and writes main Requests without a product.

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

## Birth date field (deployed 2026-12-28, PM approved)
- Question ON-02: the month list shows English names in the Persian form too, and the Persian form has a link under the
  field to the converter at `https://www.time.ir` (new tab), as the old Zoho form had. The English form has no link.
- The saved value (`YYYY-MM-DD`) is unchanged, so Zoho, Notion and the PDF are not affected.
- Checked on Staging and Production: build entry, all assets 200, both languages rendered with a synthetic in-page
  bootstrap (nothing sent to the server), an invalid link still answers 401. No form was submitted for this change.
- Package SHA-256 85ce4e30...fb6dd, the same file for both; both one-shot cron lines removed, 4 standing jobs left
  (2 Notion reconcile, 2 consult flush).

## Rollback (Production)
| To undo | Do |
| --- | --- |
| The whole new form | Zoho org variable `s2f_new_onboarding_enabled` = `false` (immediate; customers get the old form link) |
| Next-cycle links (BL-018) | First `requestformondeal1` from its Revisions tab (remove the `renewal` line), then restore `~/s2f-backups/onboarding-prod-output-pre-ae7b763` (= ff2afe1), restart. Never the other order: the old build answers 400 to the extra key |
| Build ff2afe1 | Restore `~/s2f-backups/onboarding-prod-output-pre-ff2afe1` (= e696476), restart |
| Build e696476 | Restore `~/s2f-backups/onboarding-prod-output-pre-e696476` (= 121cf8d), restart |
| Build 121cf8d | Restore `~/s2f-backups/onboarding-prod-output-pre-121cf8d` (= 753f414), restart |
| English | Remove the `SetEnv SIX2FIT_ENGLISH_UI on` line (backup `~/s2f-backups/htaccess.onboarding-prod-pre-english-20261220`), restart; restore `send_onboarding_form_v2` from its Revisions tab |
| A Zoho function edit | The function's Revisions tab |
| The Notion page layout | `evidence/notion-onboarding-page-layout-before-2026-12-16.json` in the CRM repository |

Restart = TERM to the app's worker through a one-shot cron script (`SYSTEM.md`, section 7). Never use "Terminate host
processes".
