# Onboarding form - history to the launch and after

Why things are the way they are. Dates are commit or deploy dates; commit ids are in this repository. The Zoho-side
change plans, decisions and the full launch report are in the CRM repository (`six2fit-crm`):
`docs/forms-launch/ONBOARDING-LAUNCH-REPORT-2026-12-16.md`, `changes/proposed/ONBOARDING-*`,
`docs/decisions/LAUNCH-DEC-002-onboarding-restart-decisions.md`.

## Before this repository
- After payment the customer got a link to a **Zoho Forms** form (forms.six2fit.com). The link was readable (Deal id,
  product name, send date, first-request flag in the URL). A team member created the Zoho Request by hand, and the
  nutrition team copied from the Notion onboarding database into «درخواست ها».
- Goal (FORMS-CRM-001): one form the team owns, on the company host, that creates the Request by itself, keeps files
  in WorkDrive, fills Notion, and cannot be opened or altered through a guessable link.

## 2026-10-11 to 10-14: foundation
- Lovable-built app imported into git; host path chosen (ShetabanHost, Node 22, Passenger, `node-middleware` build).
- Backend (63c2b54): signed link tokens (v1 consultation hand-off, v2 Deal link), server-side validation, idempotent
  submit. Frontend sends real file bytes and a stable submission id per link.
- Post-payment initiation model (8d6e8b9): one verified order, one Deal, one link, one delivery, with revocation.

## 2026-10-17 to 10-21: Requests mapping, design, WorkDrive, links
- Requests mapping v2: every answer key classified, Sandbox-verified structured copies (0938d5c).
- UI aligned with the 6toFit design system; defects DEF-01 to DEF-05 (phone prefill, placeholder, stress slider, logo).
- Decision O1 (2026-10-20): the consultation form gives no access to onboarding; the hand-off is off by default.
- Link issuer, Deal-aware directory, WorkDrive adapter and `workdrive-key` persistence (399473d, b0cc1e6); read-only
  CRM reader and durable link registry (6ac4c53); readiness and reconciliation endpoints (3b94639).
- Verified-payment invitation and an email delivery adapter were built (31b61bf, a99b74c) and left off: Zoho keeps
  sending the email.
- Explicit `sandbox | production` CRM environment (766988a); private env file loaded before start (a064944).
- Live Sandbox tests for zero-file, single-file and multi-file submissions, operator-gated.

## 2026-10-24: Notion
- Notion sync after CRM and WorkDrive persistence, against a test database, with a durable pending ledger (43dd92e).

## 2026-12-07 to 12-14: release preparation
- D-3 controls (44c9198): Deal guard (legacy link, remaining package, recent completion), daily counts-only link report.
- Telegram support button on the success screen; brand name 6toFit everywhere (f92317d, 5526cdf).
- 40 PM-approved answers written to Requests fields (07be9b4, ONBOARDING-FIELD-DECISIONS-001).
- Readable Persian PDF of each submission in WorkDrive (9be9637).
- Notion: UTF-16 splitting, photo columns link to WorkDrive instead of uploading copies, legacy English values so the
  team's copy formulas keep working (7ee5569, 188f5a8, cb8e4d1).
- Production mode and Notion live target, both fail-closed (a9fa97f, release step B2).
- Production parity for Requests: Forms owner, only existing fields, the full 314-field list (c277cdf, 35dea34).
- Cron helper for Notion reconcile accepts exactly the Production host (f43c612). Used link shows "already submitted"
  (ef908d6).

## 2026-12-16: the launch
- **Live at 10:38:40 UTC**: kill switch `s2f_new_onboarding_enabled` set to `true`. The automatic email carries the
  new link; Create Form is the manual path; Request Form shows a message.
- Nine builds on the day (4e59a80 to 4c32e7e), driven by the team's first look at real output:
  - every remaining answer got its own Notion column and its own Requests field (PM: no "supplementary" blob);
  - referrer phone decision D3 amended: shown in Notion and Zoho, still not in the PDF;
  - Notion page laid out in form order; duplicate columns hidden; equipment formula got bench and body weight;
  - new-form muscle goal copies as «3 - عضله سازی».
- Zoho: four new Requests fields and two picklist values. PM test form passed end to end.

## 2026-12-17 to 12-22: after the launch
- **12-17:** an old Zoho Forms link on the Deal no longer blocks Create Form (8ded2ee). New Deal field
  `First_Request`; both senders write it and `Request_Form_Sent_At`.
- **12-19:** 53 new-form columns added to the team database «درخواست ها» and its onboarding view.
  `Request_Form_Sent_At` was 6 hours early (time written without an offset); fixed in both senders, old values left.
  English form built (bcee878, 753f414), tested on Staging, deployed to Production with the switch off.
- **12-20:** English turned on in Production; the English email button gets the English link; Create Form writes both
  links. Consultation Deals exempt from the remaining-package guard (c44282d).
- **12-21/22:** goal weight asked for every goal (121cf8d). The Notion test database was found 61 columns behind and
  repaired. A real customer hit an unexplained refusal, so refused fields are now shown to the customer and logged
  (cdf8ce3), and submit events go to stderr because the host keeps nothing else (e696476, live 12-22 11:10 UTC).

## Decisions worth remembering
| Decision | By | When |
| --- | --- | --- |
| Consultation gives no onboarding access (O1) | PM | 2026-10-20 |
| Zoho keeps sending the payment email; the server only issues links | PM | before launch |
| Files only in WorkDrive; Notion holds links, not copies | PM | 2026-12-10 |
| Every answer has its own Zoho field and Notion column | PM | 2026-12-16 |
| Referrer phone in Notion and Zoho, not in the PDF (D3 amended) | PM | 2026-12-16 |
| An old link never blocks a new one | PM | 2026-12-17 |
| Earlier `Request_Form_Sent_At` values are not backfilled | PM | 2026-12-19 |
| English form on; answers stored in Persian | PM | 2026-12-20 |
| Consultation Deals exempt from the remaining-package guard | PM | 2026-12-20 |
| Goal weight required for every goal (number or "not sure") | PM | 2026-12-22 |
| WorkDrive folder and View Documents limited to the PM and three viewers, Administrators only | PM | 2026-12-16, open for review |
| SMS off and out of scope | PM | before launch |
