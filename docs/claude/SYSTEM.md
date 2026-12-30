# Onboarding form - system guide

What the form is, what it talks to, the business rules, what depends on what, and how a build reaches the host.
State as of 2026-12-22 (build e696476), written 2026-12-28 from the launch report and handoffs. When this file and the
code disagree, the code wins: fix this file.

## 1. The journey in one page
1. A customer pays (WooCommerce order, synced to a Zoho Deal). Zoho's automatic sender `send_onboarding_form_v2`
   asks the form server for a link for that Deal and emails "Payment Confirmed" with a Persian and an English button.
   Refunded, cancelled or unpaid orders get no email; free or gift orders do.
2. For a later round or a manual send, staff press **Create Form** on the Deal (`requestformondeal1`). It writes
   `Persian_Form_Link` and `English_Form_Link` on the Deal and sends no email; the agent sends the link.
   The old **Request Form** button only shows a message.
3. The link is a signed token bound to one Deal. The customer opens `onboarding.6tofit.com` (Persian, RTL) or the same
   link with `?lang=en` (English, LTR). Known values are prefilled from the Deal and Contact. A draft is kept in the
   browser for that link only.
4. On submit the server validates everything again, de-duplicates, and then, in this order:
   - stores the files and a canonical JSON of the answers in **Zoho WorkDrive** (one folder per form, named by the S2F Key);
   - creates exactly **one Request** in Zoho CRM, linked to the Contact and the Deal, every answer in its own field;
   - Zoho automations then set the Deal Stage to Form Completed and reduce Remaining Package by one (as before);
   - writes a readable Persian **PDF** of the form to the WorkDrive folder;
   - creates the **Notion** page in the onboarding database (inline when fast enough, otherwise by the reconcile cron,
     at most about 10 minutes later).
5. The customer sees the thank-you page with the Telegram support button. A used link shows "already submitted".
6. The nutrition team copies from the Notion page's formula columns "(1)" into the Notion database «درخواست ها» by hand.

Rollback of the whole launch is one switch: Zoho org variable `s2f_new_onboarding_enabled` = `false` sends customers the
old Zoho Forms link again. Customers who already hold an old link keep using the old form.

## 2. Code map (developer)
Stack: TanStack Start, React, TypeScript, Tailwind, Zod, Vitest. Server build: Nitro, preset `node-middleware`
(`scripts/build-shetaban.mjs`), started on the host by `passenger.cjs` after `load-private-env.cjs`.

| Path | Role |
| --- | --- |
| `src/routes/index.tsx` | The page. |
| `src/lib/onboarding/data.ts` | Questions, options, steps, visibility rules (question codes such as `ON-12`, `NU-21`, `HL-03a`). |
| `src/lib/onboarding/i18n.ts`, `i18n-en.ts` | Persian and English text. Answers are stored in Persian whatever the page language. |
| `src/lib/onboarding/draft.ts`, `files.ts`, `integration.ts`, `countries.ts`, `support.ts` | Browser draft, file handling, API calls, dial codes, Telegram support address. |
| `server/middleware/six2fit-api.ts` | Nitro entry for the API; only delegates. |
| `src/server/onboarding/http.ts` | Request dispatcher: bootstrap, submit, internal endpoints, host check, body limit. |
| `src/server/onboarding/service.ts`, `validate.ts`, `fields.ts`, `canonical.ts`, `errors.ts` | The submit logic, validation, the canonical document. A refused submit answers 422 with the field list. |
| `src/server/onboarding/tokens.ts` | Signed link tokens (v1 consultation hand-off, off; v2 Deal link, live). |
| `src/server/onboarding/links/` | Link issuer (`issuer.ts`, the Deal guards), durable registry, read-only CRM reader, prefill, product map, daily counts report. |
| `src/server/onboarding/ledger.ts` | Idempotency ledger in front of the CRM write (same design as the consult form). |
| `src/server/onboarding/crm/` | Zoho client and config, Requests mapping (`requests-mapping.ts`, `field-disposition.ts`, `requests-fields.production.ts`, `requests-schema.snapshot.json`), store, mock. |
| `src/server/onboarding/workdrive/` | WorkDrive API, storage, token provider, reconciliation. |
| `src/server/onboarding/notion/` | Notion mapping (`mapping.ts`), sync, ledger, config, `test-db-schema.ts`. |
| `src/server/onboarding/pdf/` | Persian PDF (`submission-pdf.ts`, `rtl.ts`, embedded IRANYekanX fonts). The consult form's PDF code is a copy of this. |
| `src/server/onboarding/ops/ops.ts` | Signed operations endpoints: readiness, reconcile, Notion reconcile. |
| `src/server/onboarding/payments/` | Verified-payment invitation and email delivery (ONB-PAY-01). Built and tested, **not used in Production**: Zoho sends the email. |
| `src/server/onboarding/deployment.ts` | Staging or Production mode, fail-closed. |
| `scripts/` | `build-shetaban.mjs`, `notion-reconcile.cjs` (cron helper), `link-report.cjs`, `gen-pdf-fonts.mjs`. |

Endpoints (exact list in `http.ts`): `GET/POST /api/onboarding/bootstrap` (open a link, prefill), `POST
/api/onboarding/submit`, `POST /api/internal/onboarding-link` (the issuer Zoho calls, HMAC-signed), `POST
/api/internal/onboarding-readiness`, `.../onboarding-reconcile`, `.../notion-reconcile` (operations, HMAC-signed), and
`GET /__s2f/runtime` on Staging only (build id). The host routes them through `/?six2fit_api=<name>`.

Commands:
```
npm test                 # all tests (vitest); live tests are skipped unless explicitly enabled
npx tsc --noEmit -p .
node scripts/build-shetaban.mjs    # set VITE_BUILD_ID=<commit> first; writes .output
```
Last recorded result (cdf8ce3): 612 passed, 13 skipped, `tsc` clean.

## 3. Business logic (product)
**Who gets a link (issuer guards, `links/issuer.ts`):**
- `NO_REMAINING_PACKAGE`: the Deal has no package left. Consultation Deals are exempt (PM, 2026-12-20).
- `RECENT_COMPLETED_REQUEST`: a Request was completed recently for this Deal (window in days, setting).
- `NO_CONTACT_CHANNEL`, `DEAL_NOT_FOUND`, `INVALID_DEAL_ID`: the Deal cannot be served.
- An old forms.six2fit.com link on the Deal does **not** block any more; the new link replaces it (PM, 2026-12-17).

**Orders with several products (6tofit.com, only with `SIX2FIT_ORDER_ITEMS=on`; not deployed yet):** a Deal with `Order_Items` rows gets
one link per row that has a form. Snack = scope `Training`; Cellulite = `Combo` with the cellulite questions, shared with the main form
while the main row has cycles left. Cycles and the recent-form window are counted per product, from the Requests of the Deal
(`links/order-items.ts`). A Deal without rows is unchanged.

**One link, one form, one Request:** the link id (`jti`) is the idempotency key; the S2F Key looks like
`onb2_<dealId>_...`. Persian and English links of one issue are the same session: after one is submitted the other
cannot submit again. A repeated identical submit is deduplicated; a different one is refused.

**Deal fields the senders write:** `Persian_Form_Link`, `English_Form_Link`, `Request_Form_Sent`,
`Request_Form_Sent_At` (UTC since the 2026-12-19 fix; the 12 earlier values are 6 hours early and stay so by PM
decision), `First_Request` (boolean, from the issuer).

**Questions:** seven sections in form order (personal, goal, health, nutrition, training, photos and documents,
referral). Rules worth knowing:
- Goal weight (`ON-12`) is asked for every goal: a number or «مطمئن نیستم» (PM, 2026-12-22).
- Pregnancy and breastfeeding carry the child's age (`HL-03a`, `HL-03b`).
- Referrer phone (decision D3, amended 2026-12-16): written to Notion and to Zoho `Referrer_Phone`, never printed in the PDF.
- Photos and medical documents live only in WorkDrive; Notion photo columns hold WorkDrive links.

**Zoho Requests:** every answer has its own field, except the seven file or photo keys and `MS-01` (not asked). A value
that does not fit its field is left out of the structured copy and kept in the raw JSON; nothing is truncated. The
Request owner is the Forms user, as with the old form.

**Notion page:** old columns are filled as before so the team's copy formulas keep working, and every answer also has
its own column. `LEGACY` in `notion/mapping.ts` turns new codes into the old English values the formulas expect, for
example muscle gain and body recomposition become «3 - عضله سازی», supplement "unsure" becomes "Not sure", and
breastfeeding becomes "Breastfeeding - <age>". The page is laid out in seven form-order sections; nine duplicate
new-form columns are hidden. Existing pages are not rewritten by new builds.

**English:** `?lang=en` shows the English form only when `SIX2FIT_ENGLISH_UI` is on (Production: on since 2026-12-20).
The issuer then offers both links. Staff text in Zoho, Notion and the PDF stays Persian.

**Reminders (3, 14, 30 days):** unchanged Zoho automations; they run only on Deals with "Test" in the name.

**Refused submissions:** the form jumps to the first step with a refused field and marks it; the server logs
`onboarding.rejected.invalid_payload` with `path:code` pairs, never values.

## 4. Integrations (DevOps)
### Zoho CRM
| | Production | Sandbox ("CA Dev") |
| --- | --- | --- |
| UI | `crm.zoho.com/crm/org850673614` | `crmsandbox.zoho.com/crm/org850673613` |
| Used by | `onboarding.6tofit.com` | `onboarding-staging.6tofit.com` |
| Kill switch `s2f_new_onboarding_enabled` | `true` since 2026-12-16 10:38:40 UTC (variable id 6067417000138612001) | `false`; on only for a test click |

- Browser-session API calls need `X-CRM-ORG` and `X-ZCSRF-TOKEN: crmcsrfparam=<cookie>` (cookie `CSRF_TOKEN` in
  Production, `CT_CSRF_TOKEN` in the Sandbox).
- Module `Requests` (custom): the form's record. Fields added at launch: `Referrer_Phone`, `Phone_Country_ISO`,
  `Goal_Weight_Unsure`, `Cellulite_Photo_Consent`; picklist values `Goal` = Body Recomposition, `Workout_Location` =
  Basic Gym. Button **View Documents** opens the WorkDrive folder (Administrators only).
- Deluge functions (sources and change plans in the CRM repository):
  | Function | Role |
  | --- | --- |
  | `send_onboarding_form_v2` | Automatic email after payment; the English button gets the English link |
  | `requestformondeal1` (UI name RequestFormOnDealWithoutSend) | The Create Form button |
  | `requestformondeal` | Old Request Form button: message only |
  | `requestformondealwithoutsendformobileapp_1` | Mobile app path |
  | `autorequestformsentinevery25days` | Not scheduled |
  Edit only in the Zoho editor; previous versions are in each function's Revisions tab.
- Two OAuth grants: a **writer** (create Requests) and a read-only **reader** (Deals, Contacts, earlier Requests for the
  issuer). A third, separate grant is for WorkDrive. Scopes are listed in `docs/onboarding/PRODUCTION_MODE.md`. New
  grants are made by the PM with the helper scripts in the CRM repository; client id and secret files are never kept.
- The client checks org id, org type and module id prefix before the first write and every 15 minutes; a mismatch
  refuses to write.
- The official Zoho connectors in Claude are bound to Production; treat every write through them as a Production write.

### Zoho WorkDrive
Team folder `S2F-ONBOARDING` (private; the PM as Admin and three Viewers). One folder per form, named by the S2F Key,
holding `submission.v1.json` (all raw answers), the form PDF and the uploads. Production persistence mode is
`workdrive-key`: the Request stores the key, not the files.

### Notion
- Onboarding database «فرم غذایی و ورزشی - Onboarding» (Production): data source
  `collection://1d4d73e9-9527-81f7-a40f-000bb78ae018`. Status column `S2F Sync Status` (Pending, Partial, Complete).
- Team copy target «درخواست ها»: `collection://b4cb070a-c65f-440f-a793-3b0b3caebd26`, filled by hand; the code never
  writes to it. Its multi-select «وسایل در خانه» cannot be changed through the API.
- Staging writes to an isolated **test database**; its columns must match `notion/test-db-schema.ts`.
- Schema changes through the Notion connector are often rejected and Zapier PATCH reports success without applying;
  properties were created in the Notion UI and views ordered with the connector's update-view.

### Host (ShetabanHost, cPanel)
- cPanel at `avid.shetabanhost.com:2083`; the PM signs in, in the built-in browser. Home is `/home/tofitcom`.
- Apps (Node 22, Passenger): Production app folder `~/onboarding-prod`, document root `~/onboarding.6tofit.com`;
  Staging answers on `onboarding-staging.6tofit.com` (find its app folder in cPanel "Setup Node.js App" before a deploy).
- Each app runs `<app>/.output`. Server log `<app>/stderr.log`; the host keeps **only stderr**. Deploy logs in `~/tmp`.
- Settings: non-secret switches as `SetEnv` lines in the document root's `.htaccess` (for example
  `SIX2FIT_ENGLISH_UI on`); secrets in a private env file outside the web root, loaded by `load-private-env.cjs`
  through its ALLOWED list. Never open the private file.
- Standing cron jobs: Notion reconcile for Production (key 4233340711) and Staging (2793310231). The other standing
  jobs belong to the consult form. Never touch these.
- Backups of every replaced build: `~/s2f-backups/onboarding-prod-output-pre-<commit>`.

### WooCommerce, email
Orders reach Zoho through the existing WooCommerce to Zoho integration; the form server does not talk to WooCommerce in
Production (the `SIX2FIT_WOO_*` settings belong to the unused payment-invitation code). The email is sent by Zoho.

### Consult form
Separate repository and project. The consultation form gives no access to onboarding (decision O1); the v1 hand-off
token and the consult prefill are off in Production. The consult form's PDF fonts and `rtl.ts` are copies from here.

## 5. Settings (names only, never values)
Mode: `SIX2FIT_PRODUCTION_MODE` or `SIX2FIT_STAGING_MODE` (exactly one), `SIX2FIT_ONBOARDING_HOST`,
`SIX2FIT_FORM_BASE_URL`, `SIX2FIT_ENGLISH_UI`, `SIX2FIT_STAGING_STORAGE_DIR`.

CRM: `SIX2FIT_ONBOARDING_STORE`, `SIX2FIT_ONBOARDING_CRM_ENABLED`, `SIX2FIT_ONBOARDING_CRM_PERSISTENCE`,
`SIX2FIT_ONBOARDING_REQUESTS_MODULE`, `SIX2FIT_ONBOARDING_REQUEST_OWNER_ID`, `SIX2FIT_ONBOARDING_TRIGGER_AUTOMATIONS`,
`SIX2FIT_ONBOARDING_SET_NEW_RECORD_FLAG`, `SIX2FIT_ZOHO_ENVIRONMENT`, `SIX2FIT_ZOHO_API_DOMAIN`,
`SIX2FIT_ZOHO_ACCOUNTS_DOMAIN`, `SIX2FIT_ZOHO_ORG_ZGID`, `SIX2FIT_ZOHO_ORG_API_ID`, `SIX2FIT_ZOHO_MODULE_ID_PREFIX`,
`SIX2FIT_EXPECTED_ORG_ID`, ledger settings `SIX2FIT_ONBOARDING_LEDGER_*`.

Links: `SIX2FIT_LINK_TTL_SECONDS`, `SIX2FIT_DEAL_GUARD`, `SIX2FIT_DEAL_GUARD_WINDOW_DAYS`, `SIX2FIT_PRODUCT_SCOPE_MAP`,
`SIX2FIT_ORDER_ITEMS`.

WorkDrive: `SIX2FIT_WORKDRIVE_ROOT_FOLDER_ID`, `_ROOT_FOLDER_NAME`, `_API_BASE`, `_ACCOUNTS_DOMAIN`.

Notion: `SIX2FIT_NOTION_SYNC`, `SIX2FIT_NOTION_TARGET`, `SIX2FIT_NOTION_DATABASE_ID`, `SIX2FIT_NOTION_LIVE_CONFIRM`.

Secrets (private file only): `SIX2FIT_ZOHO_CLIENT_ID/_CLIENT_SECRET/_REFRESH_TOKEN` (writer),
`SIX2FIT_ZOHO_READER_*`, `SIX2FIT_WORKDRIVE_CLIENT_ID/_CLIENT_SECRET/_REFRESH_TOKEN`, `SIX2FIT_NOTION_TOKEN`,
`SIX2FIT_ONBOARDING_TOKEN_SECRET` (signs links), `SIX2FIT_ISSUER_CALLER_SECRET` (Zoho to issuer),
`SIX2FIT_OPS_CALLER_SECRET` (operations and cron).

Must be absent in Production: `SIX2FIT_STAGING_TOKEN_SECRET`, `SIX2FIT_ACCEPT_CONSULT_HANDOFF`. Not used in Production:
`SIX2FIT_EMAIL_*`, `SIX2FIT_ZOHO_MAILER_*`, `SIX2FIT_WOO_*`, `SIX2FIT_PAYMENT_GATEWAYS`, `SIX2FIT_CONSULT_PREFILL_*`.

## 6. Dependencies (check before you change one side)
| If you change | Also check |
| --- | --- |
| A question, option or visibility rule in `data.ts` | `validate.ts`, both i18n files, `requests-mapping.ts` and the Zoho field or picklist (Sandbox and Production), `notion/mapping.ts` (`LEGACY`, `DETAIL_COLUMNS`, `QUESTION_ORDER`), the Notion columns in Production and the test database, `test-db-schema.ts`, the PDF, the team's copy formulas "(1)", tests |
| A Requests field or picklist in Zoho | `requests-fields.production.ts`, `requests-schema.snapshot.json`, the mapping, Zoho automations on Requests and Deals |
| A Notion column name or type | `mapping.ts`, `test-db-schema.ts`, the test database, the page layout (send the full layout), the formulas, «درخواست ها» views |
| The token format or `SIX2FIT_ONBOARDING_TOKEN_SECRET` | Every unused link already sent to a customer stops working |
| The issuer response or guards | `send_onboarding_form_v2` and `requestformondeal1` in Zoho (both read it), the Deal fields they write |
| `SIX2FIT_ISSUER_CALLER_SECRET` | The same value in the Zoho functions' configuration |
| `SIX2FIT_OPS_CALLER_SECRET` | The reconcile cron jobs |
| The kill switch | All guarded senders at once |
| `load-private-env.cjs` ALLOWED list | The copy on the host ships with each package; a new secret name needs a new deploy |
| Fonts or `rtl.ts` | The consult form's copies |
| Zoho or WorkDrive grants | Submit, the issuer (reader), WorkDrive storage and reconcile each use their own grant |
| Log calls in server code | The host keeps only stderr: use it for anything that must be readable later |

## 7. Deploy runbook
Staging first; Production only with the PM's yes. Same package for both whenever possible.

1. Be on the live commit (`HANDOFF.md`) plus your change. Tests and `tsc` green.
2. Build with the commit as build id: `VITE_BUILD_ID=<commit>` then `npm run -s build:shetaban`. Note the name of
   `.output/public/assets/index-*.js`.
3. Package: `tar -czf onboarding-<env>-<commit>.tgz .output passenger.cjs load-private-env.cjs`; take its SHA-256.
4. Upload to `~/s2f-backups` on the host: the PM uploads it in the cPanel File Manager, or from the built-in browser
   with a file input and `Fileman/upload_files` (slow, about 25 KB per second).
5. Save a one-shot script (`s2f_onb_<env>_deploy_<commit>.sh`, a copy of the previous one with commit and hash
   replaced) with `Fileman/save_file_content`. Send the content URL-encoded: FormData turns line feeds into CRLF. Read
   it back: new hash present, old commit absent, no CR.
6. Add a cron line `* * * * *` for it (`Cron::add_line`). The script checks the package hash, backs up `.output` to
   `onboarding-<env>-output-pre-<commit>`, unpacks, copies assets to the document root, sends TERM to the app's worker
   and writes a guard file `.deployed-<commit>` so it cannot run twice.
7. Read `~/tmp/s2f_onb_<env>_deploy_<commit>.out` **within the first minute** (later runs empty it): expect
   ASSETS_COPIED, SWAPPED, TERM, DONE. Then remove the cron line (`Cron::remove_line`); `listcron` must show only the
   standing jobs.
8. Verify: home page and all assets answer 200, the live `index-*.js` equals the local build, Persian and `?lang=en`
   load; on Staging `/__s2f/runtime` shows the commit.
9. A switch in `.htaccess` (for example English) is changed the same way: backup the file to `~/s2f-backups`, edit,
   restart the worker.
10. Update `HANDOFF.md`; ask the PM to merge to `main` (ff-only) and push.

Rollback: restore the `...-output-pre-<commit>` folder with the same one-shot pattern, or deploy the previous package.
Keep page-script calls short (the browser tool times out at about 45 seconds); if a call times out, read the state,
do not run it again.

## 8. Testing rules
- Unit and integration tests run against mocks (`mock-zoho.ts`, `workdrive/mock.ts`, `notion/mock.ts`). Live tests
  (`*.live.test.ts`) run only with explicit switches and the PM's approval.
- Staging end-to-end: a synthetic Deal in CA Dev named `S2F-TEST-ONB-TEAM-...`, kill switch on for the one Create Form
  click and back to `false`, fictional answers, then check the Sandbox Request, the WorkDrive test folder and the
  Notion test page.
- Never create fictional records in Production. Production checks are read-only and wait for the next real form,
  unless the PM asks for a named test and its cleanup.

## 9. Gotchas learned
- The checkout is shared between sessions; `src/routeTree.gen.ts` and the `.code-workspace` file were committed by
  accident twice. Stage by file name.
- The host keeps only stderr; `console.info` lines vanish.
- The Notion test database fell behind the mapping once (61 columns) and every Staging Notion write failed for ten
  days without anyone noticing. Check `S2F Sync Status` after Staging tests.
- Zoho reads a date-time without an offset in the org time zone: always write an explicit offset.
- Zoho search lags about 20 seconds behind a create and its unique check is not atomic; that is why the ledger exists.
  A search that finds nothing is never proof that nothing was written.
- Notion rich text is limited to 2000 UTF-16 units per piece; the mapping splits by UTF-16 length.
- cPanel sessions expire mid-task; the PM signs in again. `restart.txt` alone does not restart the app on this host;
  the script also sends TERM to the worker.
- Function source backups made during edits sit in browser localStorage of the Zoho origin (keys starting `s2f_`);
  they are per browser and not a durable backup. The Revisions tab is.
