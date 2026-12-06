# Implementation guide

Version 0.6 · 6 December 2026 · Academic project · Submission candidate

## 1. Purpose and current boundary

This guide explains how to inspect the prepared solution and run its isolated application demonstration. It also identifies what a future authorized live setup requires. It is not evidence that those setup steps have been performed. Start with the [project README](../README.md), [architecture](Solution_Architecture.md) and exact [workflow design](Workflow_Design.md).

Keep the existing architecture and source. The React rebuild adds a same-origin Python API and its pinned web dependencies. It retains the existing gateway and recovery classes, business schemas and workflow authority. Current candidates remain inactive/default-off. The two existing functional gaps are corrected in prepared scope. Final content review and release approval remain pending.

---

## 2. Inspect the prepared files

1. Read the approved requirements and database design. Identify the three synthetic products, nine business tables and separate operational lock/journal.
2. Inspect the 17 current workflow JSON files listed in Workflow design §1 and the recovery release inventory. Their logical identifiers are project IDs; real workflow/table/chat/credential IDs remain explicit placeholders.
3. Open `../assets/n8n/index.html`. Open its HTML parameter viewer and relevant canvas/node PNGs. Use these exact views with their matching JSON; they are workflow configuration design views.
4. Inspect the application source under `../application/`. Its eight screens call a single gateway; there is no direct browser-side Airtable access.
5. Read the [test strategy](../testing/Test_Strategy.md) and workbook before making verification claims.

Do not import workflows, bind real credentials or activate schedules merely to inspect this package.

---

## 3. Run the React application

The supplied frontend is React 19.3.1 + TypeScript 7.0.2, built with Vite 8.4.1. The Python API uses FastAPI 0.165.2 and the exact pins in `application/requirements.txt`. Python 3.12 was verified in this change. Python 3.15.2 is the presenter's installed version; its installation and application behavior remain to be checked on that Windows machine.

From the extracted `application` directory in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe start_app.py
```

Alternatively, double-click `Start_RetailFlow.cmd`. It creates the environment if absent, installs the pinned dependencies and starts the same command. It does not activate external services. Open **http://127.0.0.1:8000** and keep the terminal open. Stop with Ctrl+C. No Node.js installation is needed to run the included `dist/` frontend. The Python API must serve this build; opening `dist/index.html` directly is unsupported.

The default `ERP_MODE=demo` uses the original isolated Python gateway. It starts with sample records dated 29 November 2026, revenue ILS 777.00, gross profit ILS 337.00, one paid order and stock availability 99/98/100. Records and pending payloads are held in one server process per browser session, not in a durable business database. A server restart resets those sample records. Keep recovery receipt files outside the app. Review history and complete or reconcile pending requests before restarting. The interface has no yellow presentation banners or offline/synthetic wording; this visual choice does not establish real provider access.

The private hosted review uses the same React pages with a separate browser-local review transport and sessionStorage. Its bounded manager answers are deterministic examples, not model inference. The connected build contains no review adapter and never falls back to fixtures after a server failure. It reuses `server/erp_client.py` and `server/demo_gateway.py` unchanged from the predecessor. No real AI, email, Telegram, Drive file, tax document or payment is produced by either isolated option.

All management changes retain recovery review, one prepared request, receipt download, explicit saved acknowledgement and explicit submission. An uncertain/restored request cannot be replayed. Manual reconciliation acknowledgement clears only local display state after operator verification; it does not verify or repair a business journal.


---

## 4. Future live setup checklist

These steps are prerequisites for separately authorized implementation, not instructions to execute as part of the academic preparation.

| Component | Required setup and verification |
|---|---|
| n8n | Confirm the actual version/plan against selected 2.49.8 definitions, timeout/retention/API capability and native caller restrictions. Import inactive candidates only after authorization; verify installed node fields and real child workflow IDs. |
| Airtable | Create the nine typed tables and native links exactly from Database design. Map actual base/table/field IDs. Use a credential limited to the required base and read/write scopes; verify complete pagination, empty-field and permission behavior. Seed only the approved synthetic products and initial movements. |
| PostgreSQL | Confirm engine, driver, host/TLS and grants before applying the exact two operational tables/five function definitions in Database design §4. Test parameter binding and lock/journal invariants. No business data belongs here. Recovery privileges stay separate from runtime privileges. |
| Google services | Provision and independently verify the receiver trust boundary/authserv-id before enabling trusted_receiver; a header alone grants no trust. Bind the required Gmail/Drive OAuth credentials and fixed restricted folders. Verify sender, recipient, file identity and owner-only recovery-original storage. Confirm real quotas/token behavior for the account rather than assuming the educational setup. |
| Telegram | Use distinct customer/manager credentials; bind real allowlisted owner sender/chat IDs. Verify official API host and webhook/caller restrictions. |
| OpenAI and policy index | Bind the exact models/settings recorded in Agent/Workflow design. Use approved public synthetic policy; rebuild manually through WF-CS-02. Missing knowledge must produce a safe unavailable/escalation response. |
| Application | Configure server-only secrets, HTTPS, OIDC issuer/subject and owner allowlist. Verify gateway Header Auth on each request. Keep `ERP_MODE=live` disabled until the entire setup boundary is approved and verified. |

Resolve every `REPLACE_WITH_` environment value using actual configured resources. Never invent platform-assigned IDs or place tokens in URLs, receipts, source files or screenshots. Follow Workflow design for each exact parameter; this guide does not duplicate those configurations.

---

## 5. Manual recovery and normal operation

Phase 1 deliberately uses manual recovery. The application receipt identifies an unresolved request; it neither contains its payload nor authorizes replay. Preserve the operation ID when a response is unknown. A busy response permits the documented explicit retry of that same prepared request; an unknown response does not.

An authorized operator follows Workflow design §25.4: establish that the original execution/provider calls are quiescent, inspect the journal and exact retained original, validate its release/fingerprint/frozen effects, reconcile each original step in order, then verify final invariants and terminal journal/lock state. Use `Manual_Recovery_v0.2.js` for its limited local binding inspection and the existing recovery-only SQL permissions. The helper performs no network, provider or SQL operation and proves neither permissions nor provider effects.

Never restart the whole workflow, generate a fresh business UUID, resend blindly, force-unlock after a timeout or automatically compensate. If evidence is insufficient, retain the hold and document the unresolved incident. Automated recovery is future conceptual work.

---

## 6. Verification and readiness

Reuse the recorded source, static and functional evidence for unchanged artifacts. The local unittest commands are in §7; run them again only for changed code, a relevant environment change or an unresolved failure. Repeated passing runs are not new unique coverage.

A future authorized setup must verify actual node compatibility/import, SQL semantics, permissions, UI/OIDC, provider behavior and integration boundaries. For preparation approval, complete the prepared missing functionality and review its affected evidence and preserve unrun runtime checks. The current overall gate is RELEASE REVIEW PENDING; formal/runtime statuses are unchanged. Follow the [test strategy](../testing/Test_Strategy.md); do not weaken necessary controls or silently expand scope to make setup appear complete.

---

## 7. Repository reproduction

From the repository root, the application source is in `application/`. Run its unchanged contract checks from that folder:

```sh
cd application
python -m unittest discover -s server -p "test*.py"
python -m compileall -q server
```

The test modules use synthetic fixtures and mocked transport. For the current targeted JavaScript checks, use Node.js24 or newer and the existing pinned verification-only libraries:

```sh
cd ../testing
npm ci --ignore-scripts
npm test
```

These checks execute prepared Code with controlled provider/controller data. They neither activate n8n nor perform external effects. Test paths/imports have been adapted to this repository layout. Recorded historical evidence remains in `testing/evidence/`; new local outputs go to the ignored `testing/.results/` directory. Reproduced passes are regression observations and do not increase unique historical coverage. Real environment prerequisites remain as described above.

The current native JSON files in `workflows/` are self-contained; `workflows/lib/` holds the corresponding shared preparation components, not a production module loader. Policy and recovery provisioning sources are in `workflows/config/`. The configuration example is `application/server.env.example`. No secrets are supplied.


---

## 8. Frontend development and verified boundaries

From `application/`, run `npm ci --ignore-scripts`, then `npm run build:connected` to build the same-origin API version. `npm run build` produces the browser-local review version; do not substitute it for the connected artifact. `node tests/review-api.test.ts` exercises the isolated review adapter on Node 24. The recorded connected build omits the review chunk.

The API checks session/owner identity, allowed actions, field types, request size, same-origin/CSRF controls and receipt identity before dispatch. Live mode is disabled by default and fails closed when configuration or owner authorization is absent. The implementation includes OIDC authorization-code/PKCE and issuer/subject/expiry checks, but no real provider login was performed. An HTTPS-capable ASGI deployment must be configured and independently verified before live operation. The supplied loopback launcher is for the isolated local mode. A one-process in-memory session store has a 1,000-session cap; durable multi-process session management is not implemented.

Verification on 6 December 2026: TypeScript and both Vite modes build; 69 Python tests pass (57 existing contract regressions plus 12 API tests), the TypeScript review assertion suite passes, and all eight screens were inspected in the browser. The browser walkthrough created a customer through receipt submission, retained the original lead consent date, calculated a one-monitor quote of ILS 599.00 + 107.82 VAT = 706.82 and checked finance/task/chat presentation. These results do not establish n8n execution, real OIDC, provider delivery, Windows Python 3.15 compatibility or production readiness. Exact evidence is in `testing/evidence/React_Migration_Verification_v0.1.json`.


---

## Presentation correction, 6 December 2026

The current n8n visual pack is v0.6. All17 canvases and263 node panels use plain configuration views without repeated presentation warnings. Exact workflow/node/configuration source is unchanged. Detailed methodology and execution limits remain in the testing records. The existing nine web application screenshots are accepted for the demonstration; no additional owner screenshot walkthrough is required. See Presentation_Cleanup_Verification_v0.1.json.


---

## 9. Release source and build inclusion

The release uses `src/format.ts` for shared formatting, separate from `Dashboard.tsx`, so extensionless imports are unambiguous on case-insensitive filesystems. Unused predecessor Dashboard fixture/calculation exports are omitted; the original gateway and review adapter remain the data authorities. The prebuilt connected `dist/` directory is intentionally tracked for the Python-only Windows launcher. Development dependencies and environment files remain excluded. Rebuild with `npm run build:connected`; the browser-review build remains a separate option.
