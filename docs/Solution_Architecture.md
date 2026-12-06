# RetailFlow – Solution architecture

| Document control | Value |
|---|---|
| Version | 0.16 |
| Date | 2026-12-06 |
| Status | Working technical design; review and verification in progress |
| Requirements baseline | Product_Requirements.md, v1.6 |
| Implementation scope | prepared implementation; no live deployment or execution |

## 1. Architecture and scope

The system supports one fictional Israeli B2C retailer, one warehouse, three products and ILS transactions. Deliver the complete agreed Phase 1 product; no separate MVP. The architecture centralizes deterministic business processing in n8n Cloud, with Airtable as the sole business data source. ADR-001 (approved) adds PostgreSQL solely for operational coordination: a persistent transaction lock and request journal. The app uses React + TypeScript and a same-origin Python API adapter. Live deterministic business authority remains in n8n. Three OpenAI-based agents support sales, customer service and business management. Business decisions, financial calculations and writes are controlled by workflows rather than language models.
```mermaid
flowchart TD
  O[Owner] --> R[React interface]
  R --> S[Python API]
  O --> M[Private manager Telegram bot]
  C[Customer] --> T[Customer Telegram bot]
  S --> G[Authenticated n8n gateway]
  M --> N[n8n manager workflow]
  T --> E[n8n customer workflow]
  GM[Gmail events and schedules] --> L[n8n sales workflows]
  G --> B[n8n deterministic business services]
  N --> B
  E --> B
  L --> B
  B --> P[(PostgreSQL coordination)]
  B --> A[(Airtable: nine business tables)]
  B --> D[Google Drive and Gmail delivery]
  N --> AI[OpenAI]
  E --> AI
  L --> AI
  E --> R[Temporary public-policy vector store]
```


---

## 2. Component baselines and integration prerequisites

| ID | Component | Design reference / prerequisites | Scope |
|---|---|---|---|
| INT-01 | n8n Cloud | 2.49.8 stable release 2026-11-27; actual Cloud instance version/plan and workflow timeout must be confirmed before runtime | Central orchestration, schedules, webhook/subworkflows and own-execution recovery-context readback (CRD-INT-01-01, execution:read only) |
| INT-02 | Airtable | Web API v0; Team proposed (100,000 monthly calls; 5 requests/s/base), PAT limited to business base and required record scopes | Nine business tables |
| INT-03 | PostgreSQL | Major 18 documentation baseline, managed TLS-accessible instance proposed; provider, exact minor, networking, backup durability and role grants pending | Persistent coordination only |
| INT-04 | React + TypeScript / Python API | React 19.3.1, TypeScript 7.0.2, Vite 8.4.1; Python 3.12 verified; exact API pins in requirements.txt | Eight screens; same-origin API, server-only gateway secrets and OIDC owner checks; real provider login unrun |
| INT-05 | OpenAI | Configured model/embedding candidates and settings in Agent design; actual availability, account limits and credentials unverified | Language, classification and policy retrieval |
| INT-06 | Telegram customer | Dedicated bot token placeholder; public enquiries, no personal orders/finance | Customer support |
| INT-07 | Telegram manager | Distinct bot token and owner chat/user allowlist; private messages only | Owner notifications and analytics |
| INT-08 | Gmail | OAuth limited to required send/read scopes; mailbox and consent policy pending | Sales and financial correspondence |
| INT-09 | Google Drive | OAuth, restricted output folder, stable document identity; exact permissions and upload strategy pending | Educational HTML documents; accepted owner-only synthetic original-effect recovery folder |
| INT-10 | Simple Vector Store | Temporary public policy only; manual rebuild and fail-closed missing-knowledge design in Workflow §§15/18; actual retrieval/isolation unrun | Customer policy RAG |

All versions are design references, not installed environments. Credentials and actual base/table/field/record IDs, URLs, tokens and chat IDs are placeholders. Do not invent environment values. Restrict PostgreSQL roles to required operational tables, use TLS with certificate verification and do not expose admin credentials in workflows. No subscriptions provisioned.

Design IDs: retain approved requirement IDs, DB-01..09 and WF-FIN/SAL/CS/MGR families. Add WF-APP-01 (gateway) and WF-CORE-01 (shared coordination/controller) as proposed design IDs, not platform-generated IDs. Nodes use workflow ID + N01 etc.; actual compatible node UUIDs and typeVersions verified during workflow configuration. AGT-SAL-01, AGT-CS-01, AGT-MGR-01. Integration IDs above are logical references; credentials use CRD-<integration>-01, with separate Telegram credentials. Actual installed versions and node schemas must be checked before preparing JSON.

---

## 3. Workflow boundaries

| Component | Purpose and owner | Requirements |
|---|---|---|
| WF-APP-01 | Authenticate, allowlist action, validate payload, route, return controlled response | ARCH-03/04/09; UI-01..08 |
| WF-CORE-01 | Exclusive coordination, consistent reads, request identity and recovery | NFR-01/02/03/05; RSK-02/03/06/08 |
| WF-FIN-01 | Order validation, price snapshot, VAT/rounding and payment request; called by order creation, no independent reservation | FIN-01/02/03; SAL-08/09 |
| WF-FIN-02 | One full simulated payment, stock commit, tax invoice and receipt metadata | FIN-04/05/06; SAL-09 |
| WF-FIN-03 | Render/store/deliver educational documents; reconcile delivery status | FIN-07/08 |
| WF-SAL-01 | Register/deduplicate leads | SAL-01/02 |
| WF-SAL-02 | Consent-based personalized initial and one follow-up message | SAL-03/06 |
| WF-SAL-03 | Correlate/classify replies and update validated states; unsubscribe | SAL-04/05 |
| WF-SAL-04 | Owner-confirmed lead conversion | SAL-07 |
| WF-SAL-05 | Order creation/reservation/cancellation, replenishment/adjustment and low stock task | SAL-08/09/10 |
| WF-CS-01 | Customer conversation | CS-01/06/08 |
| WF-CS-02 | Manually rebuild approved public policy index | CS-05 |
| WF-CS-03 | Read current products, tax-inclusive price, available stock | CS-02/03/04 |
| WF-CS-04 | Validate escalation, create task, notify owner | CS-07 |
| WF-MGR-01 | Owner-only read-only agent | MGR-01..07/09/10; UI-08 |
| WF-MGR-02 | Shared deterministic analytics and dashboard data | FIN-09/10; MGR-01..07; UI-01 |
| WF-MGR-03 | Daily 08:00 Asia/Jerusalem summary | MGR-08 |

Seventeen inactive candidates now implement these component boundaries at preparation level; shared subworkflows must not acquire a nested lock. The controller owns lock acquisition/release once per operation, and passes internal context only to explicitly trusted deterministic steps. The proposed inventory is not a commitment to 17 separately deployed workflows; merge overlapping paths when equally maintainable. Sales every 3 hours, reply check every 30 minutes, one eligible follow-up after 3 days. No new autonomous writes or new business features.

---

## 4. Transaction integrity (ADR-001 design contract)

### 4.1 Phase 1 control model

One global durable row lock is proportionate for the small business, including consistent protected reads, order/stock/payment/document-number operations, lead conversion, consent checks/send authorization and task deduplication. PostgreSQL coordinates cooperative workflows; it cannot provide distributed atomicity for Airtable, Drive or Gmail. All business writes and relevant reads must use the controller; no independent automations or manual edits bypass it. A non-expiring lock survives database connection closure. Do not use a PostgreSQL session advisory lock across separate n8n nodes: session reuse is not established.

Every mutation has a server-validated operation ID, operation kind, authenticated principal scope and canonical request fingerprint. Database_Design.md §4 defines acquire, freeze_plan, progress, finish and recovery-only transfer functions; call each as one atomic parameterized statement using native Postgres Execute Query. Use row-level journal locking inside these statements, not an open database transaction across n8n nodes. Same ID/same fingerprint returns prior terminal outcome or pending status without replay; same ID/different input or principal is rejected. Distinguish business operation identity from a unique execution/lock token. No credentials, business payloads or personal data in PostgreSQL. Journal keeps opaque identifiers, steps and external reference/status needed for reconciliation. The proposed RC-01 retains the exact necessary original outside PostgreSQL; re-entered or changed owner input is not an original recovery record. Deterministic business IDs and unique business guards are checked in Airtable while locked; Airtable primary display fields are not presumed unique constraints.

### 4.2 Acquisition and completion

1. Authenticate and validate request shape and principal; derive operation key, canonical fingerprint and fresh execution token. Read/create journal row under unique operation ID; compare fingerprint/principal/kind. Return existing final outcome; do not restart an in-progress/uncertain request.
2. Attempt a single atomic PostgreSQL INSERT ... ON CONFLICT DO NOTHING RETURNING on the global lock key. Only the execution that receives positive confirmation may proceed. If busy, return a retryable busy status with no business side effects. If response uncertain, stop; verify lock ownership and journal via authorized reconciliation, never assume success.
3. With lock held, read and validate a complete authoritative snapshot; precompute all required effects, stable references and digests; freeze the immutable ordered plan in the PostgreSQL journal before any external mutation. Each step records intent with matching reference/digest, then verified outcome and evidence reference; progress enforces plan identity and order. Never recompute a plan from a changed partial state. No automatic retry of ambiguous mutations. Recover original intent and verify digests; if evidence missing, retain lock.
4. Verify committed business state and invariants before publishing success. SQL finish requires every frozen plan entry confirmed with matching reference/digest and evidence; terminal journal update and owner-conditioned release are one transaction. Return stable result only after confirmation. Unknown completion requires reconciliation.
5. If a definite validation rejection occurs before mutation, record rejection and release. If partially applied, unknown or crashed, leave lock held and mark recovery required where possible. If journal update also failed, persistent lock still blocks others. No time-based automatic takeover. Reads requiring consistency also acquire/release the lock; a read-only failure can release only after confirming no side effect and execution ended. Do not reuse a pre-lock snapshot.

### 4.3 Manual recovery (essential Phase 1)

Workflow_Design.md §25.4 defines the prepared manual procedure and evidence/step decision table. Prove original and provider quiescence, verify the exact retained original against the immutable journal, transfer only through the separate recovery role, reconcile in original order and finish only after all invariants. Missing/absent/ambiguous evidence is a safe hold, never proof of no effect. No whole-workflow restart, automatic resend, time-based unlock or implicit compensation. Compensation requires a case-specific owner decision; no generic compensation capability is approved. Indefinite availability loss can remain when proof is unavailable, as already recognized in P2-01.

The former role template allowed SELECT and recover only; it could not actually call progress/finish to complete manual reconciliation. Database_Design.md corrects the proposed grant to these three existing functions, with no direct table write, acquire/freeze_plan authority, shared runtime login or live permission change. SQL function bodies and tables remain unchanged and engine-unverified.

---

### 4.4 Business operations

- Order creation: validate owner/customer and active products; normalize quantities to one line per product; lock; derive current availability from movements minus active unpaid reservations; reject if any insufficient; create header/items and payment request metadata, finalize Reserved status only after verifying all records. Intermediate partial data must not be reported. Cancel unpaid orders under lock; release reservation by status, without creating fake physical movements. Approved Phase 1 policy: reservations persist until confirmed full payment or authorized owner cancellation; no automatic expiry (P2-04).
- Payment: lock, verify order Reserved, exact full amount and no successful payment. Create one payment and one negative sale movement per line using stable operation/business keys; create tax invoice and receipt metadata, allocate sequential numbers by series under lock, then set Paid only after invariants checked. Physical stock decreases and reservation disappears together from the perspective of locked readers. No partial payment or automatic refund. No deletion/reuse of issued financial numbers. If a number allocation is uncertain, reconcile before proceeding.
- Document delivery: render outside the lock, then independently journal and lock external storage/send and metadata updates. Use Drive pre-generated ID for non-Workspace HTML creation (same-ID retry, 409 followed by GET/verification); unknown email send remains fail-closed. No additional coordination tables. Update document metadata via controller. Do not generate a second financial record when retrying delivery. Gmail send has no project-assumed exactly-once contract: unknown response requires reconcile Sent evidence, then manual decision; no blind resend.
- Sales: generate draft language outside lock, then acquire lock for final consent/state check and send/record outcome; do not hold lock across model calls. Serialize consent update vs send decision; if send uncertain, retain the global lock and stop protected operations until reconciled; never presume sent or retry blindly. Exact mailbox correlation/consent and receiver-trust boundaries are specified in Workflow §13/29.
- Low stock: Approved SAL-10 episode rule (2026-11-29), with recovery-task completion approved 2026-12-05: every product, including first observation already at/below threshold, gets one task and one manager notification per episode. While still low, retain the marker even after owner completion/cancellation; do not recreate the task or alert. On verified recovery above threshold, complete only that episode’s matching Open/In progress task, then clear its product marker. Preserve terminal tasks, all history and AlertStatus. A subsequent low creates a distinct episode/task/notification. Marker/task mismatch or uncertain effects stop for manual reconciliation; no blind resend or unsafe unlock. Products.LowStockEpisodeID stores the triggering operation UUID while low, cleared on recovery above threshold. Tasks.SourceReference uses LOW_STOCK:<ProductID>:<episode UUID>; retain task history, unique episode reference, stable task ID generated deterministically per product and episode (UUIDv5 namespace cd64f1b8-e5d8-4b8a-9207-2c5750953d1b over canonical [low-stock-task, product ID, episode UUID]). Tasks.AlertStatus is Pending or Sent for low-stock tasks only; blank for others. These two fields preserve durable state without a tenth table or duplicate stock balance. All marker/task writes journaled under global lock; before any write compute exact plan from consistent pre-operation state and intended post-operation availability. Freeze complete immutable plan before first external mutation (revised controller design; verification pending). Reset on cancellation/replenishment/adjustment when appropriate; payment normally keeps availability unchanged. First observation reconciliation also follows lock and plan. On marker/task mismatch stop, inspect history; no guessing or blind initialization. After commit, dispatch one journaled manager alert per episode. Persist Pending/Sent delivery status independently from task completion; if immediate dispatch fails before a send attempt, the existing daily manager workflow may scan pending alerts and dispatch separately (proposed fallback). Ambiguous provider send must be reconciled manually; no claimed exactly-once Telegram API guarantee.

---

### 4.5 Durable recovery boundary

The current generic journal holds exactly ordered {step,ref,digest} plan entries and step evidence, not business payloads. Current eleven effect-family candidates use v2-bound journal digests through the shared boundary; original helper hashes remain internal validators. Prepared RC-01 uses one minimized original JSON record, its exact UTF-8 root hash bound into each semantic effect digest, immutable plan comparison, and verified private readback before the first business/communication intent. The file excludes its own/plan digests, credentials and unnecessary tables, preventing a hash cycle and duplicated business storage. Existing canonicalization/crypto primitives suffice; no SQL function, table or public action is added.

Execution history remains supplementary; saved progress is not indefinite durable retention. Lost/redacted originals, mismatched digests or unprovable quiescence retain the lock. The prepared revision changes caller digest preparation and source-retention guards, with local source/static/functional evidence. Never reinterpret v1 journal operations as v2. Full contract, bounds, privacy, early abandonment, retention and evidence rules are in Workflow §25; manual Phase 1 adoption is prepared in the supplied artifacts; deployment/runtime is unrun.

---

### 4.6 Accepted original-retention option and phase boundary

Accepted Phase 1 design: reuse existing INT-09 in a dedicated owner-only synthetic recovery folder. One original per protected operation; reuse the sales original rather than duplicate it. Actual owner/parent/complete ACL and exact bytes must verify; file metadata is not the independent integrity anchor. Business mutation/communication waits for frozen-plan binding and positive retained-original readback.

Operational evidence preparation is outside the prepared v2 business plan. Sales uses SEND_INITIAL/SEND_FOLLOWUP followed by LEAD_STATE, allowing a proved pre-business-effect rejection after consent withdrawal without a confirmed STORE_ORIGINAL business step blocking finish. Sales v0.3 now uses the two-step business plan after verified original preparation. Partial v1 operations keep their archived protocol. Initial/follow-up and consent-withdrawal paths passed local native-wrapper checks.

Phase 1 recovery is manual. Private originals use the existing owner-only Drive integration. The owner/operator must reconcile outstanding receipts and journal outcomes before a new mutation; automatic forgotten-request discovery and autonomous recovery remain conceptual Phase 2 P2-01, unimplemented and unverified. Unknown provider effects may keep the lock held indefinitely. No live setup, deployment, provider call or automatic retry is authorized. prepared implementation is now authorized and completed in the current candidates/client; no future feature, live setup or autonomous worker is authorized.

---

## 5. Interface and security contract

Gateway is a POST webhook at a configured path, with server-side Header auth over HTTPS. OIDC authenticates the owner at the Python API; enforce explicit issuer/subject allowlist server-side on every operation (verify provider claims and session expiration in app design). Gateway key held in server secrets, never browser. Reject unknown actions, unexpected fields, invalid types/limits and unauthorized principals; route only predefined commands; no arbitrary table/query/SQL. Owner chat uses same analytics service as dashboard. Telegram manager checks chat and sender IDs before retrieval; customer tool output is restricted to public catalogue, stock and policy; validated escalation can create tasks only. Never pass raw customer records to model unnecessarily. Use separate credentials and least privilege; routine audit outputs contain operation IDs, sanitized errors and statuses, no keys or sensitive payloads. Separately restricted native execution recovery records may contain authorized synthetic provider input and prepared effects; they must not be passed to a model, treated as anonymous or retained without the verified recovery/privacy policy. Offline demo uses separate synthetic fixtures and no live calls. Detailed API payloads, HTTP responses and node versions belong in workflow/app design.

Exact gateway envelope remains {requestId,status,data}. GC-01 in Workflow §26 is now prepared in application v0.4 and gateway v0.11: all twelve exact write references, eight typed/fresh reads and matched 400/422 rejection handling. Three historical client failures remain recorded, with new correction evidence. The three owner mutations are now prepared; route bindings are20/20. No endpoint/outbox/service was added.

Keep current (5,60) client connect/read settings and actual workflow/provider/model limits; they measure different things, not an end-to-end SLA. A timeout may precede or follow commit and never proves cancellation/no effect. Preserve uncertain identity, no automatic mutation retry; restore from a minimized owner-held receipt through manual operator reconciliation after session loss. The receipt grants no authority and does not provide automatic cross-session discovery. No new status endpoint/outbox/queue is introduced. Actual ingress, queue, plan and provider timing remain deployment checks. Airtable API calls paginate (up to 100 per page), batch up to supported limits, throttle below 5 requests/s/base, honor 429 cooldown and distinguish monthly cap. No unsafe mutation retries. Store timestamps in ISO 8601 UTC; display Asia/Jerusalem; daily scheduling uses local timezone.

---

## 6. Approved Phase 2 deferrals and remaining candidates

Approved on 2026-11-29; recovery phase boundary reaffirmed on 2026-12-04 (future conceptual Phase 2, not implemented or verified):

| ID | Problem and affected requirements/risks | Phase 1 boundary and residual risk | Potential Phase 2 solution and verification |
|---|---|---|---|
| P2-01 | Partial failure or uncertain provider outcome can block processing; NFR-02/05, RSK-08 | Persistent lock, durable intent journal and authorized manual fail-closed recovery remain mandatory. Residual risk: service interruption until safe reconciliation. | Future autonomous discovery and reconciliation/orchestration with proven fencing; retain manual escalation when evidence is inconclusive. Verify interrupted writes, duplicate effects, forgotten client sessions, late responses, authorization and recovery. Conceptual Phase 2 only, not implemented or verified. |
| P2-02 | Global serialization limits throughput; NFR-02/07, RSK-03/06 | One global lock, serialized operations, busy handling and consistent snapshots; competing requests must not oversell or duplicate effects. Residual risk: waiting/rejection under contention. | Resource-scoped locking or transactional business data architecture, verified under concurrent load and failure. |
| P2-04 | Unpaid reservations can remain stale; SAL-09, FIN-09, UI-04, NFR-02, RSK-03/06 | No automatic expiry. Reservations persist until confirmed full payment or authorized owner cancellation; unpaid orders remain visible. Residual risk: unused reservations reduce availability pending owner action. | Configurable expiry workflow serialized with payment/cancellation; verify timeout/payment races, release exactly once, reporting and notifications as applicable. |

Rationale: advanced automation and concurrency are disproportionate for the agreed small academic ERP. These three deferrals are approved; no essential Phase 1 safeguard, business requirement, technical blocker or test is waived. P2-03 remains an unapproved candidate; low-stock policy separately approved.

P2-03 remains a candidate: provider outage/failover and monitoring (NFR-05/07, RSK-08). Potential solution: high-availability infrastructure and centralized alerting; Phase 1 essential logs, error reporting and recovery remain mandatory. No blocker is waived. The prepared recovery and email ambiguity paths are specified in Workflow §25/29. Actual SQL/provider and configured receiver-trust checks retain their setup boundaries; final release review is pending.

---

## 7. Verification and source record

Authoritative references checked 2026-11-29 (design baseline, not runtime): n8n stable release https://github.com/n8n-io/n8n/releases/tag/n8n%402.49.8 (release listing confirms 2.49.8); n8n Postgres https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.postgres/ (Execute Query, parameterized SQL, batching; not a cross-service transaction); webhook https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/ (POST, path, Header auth); PostgreSQL 18 https://www.postgresql.org/docs/18/sql-insert.html and https://www.postgresql.org/docs/18/transaction-iso.html (unique conflict and RETURNING, read-committed behavior); Airtable https://support.airtable.com/articles/7735693959-managing-api-call-limits-in-airtable (rate/cooldown/monthly caps), https://support.airtable.com/articles/3370222027-Linking-records-in-Airtable (reciprocal links); Streamlit https://docs.streamlit.io/develop/quick-reference/release-notes/2026 and https://docs.streamlit.io/develop/concepts/connections/authentication (release, OIDC); Gmail https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send (send API response, no documented request idempotency in method). Live n8n plan/version, concurrency page, Postgres node source/version, RAG lifecycle, provider credentials and integration-specific APIs remain to verify before configuration. No actual platforms accessed.

Static review: component IDs and boundaries mapped to baseline families; all nine business tables retained; no agent direct business write permission. Controller SQL prepared in Database_Design.md; exact node schemas, implementation files and independent SQL parser/engine validation pending. Added authoritative references 2026-11-29: https://www.postgresql.org/docs/18/explicit-locking.html (row locks), https://www.postgresql.org/docs/18/sql-createfunction.html (function/security), https://www.postgresql.org/docs/18/plpgsql-control-structures.html (function control flow), https://developers.google.com/workspace/drive/api/guides/create-file (pre-generated IDs and duplicate-safe retry), https://developers.google.com/workspace/drive/api/reference/rest/v3/files/generateIds (endpoint). Functional/logical test conditions: competing orders for last item, duplicate request (same/different fingerprint), wrong-owner release, crash before/after Airtable write, uncertain Gmail send, cancellation vs payment, sequential numbering and consistent snapshot, consent withdrawal vs send, rejected insufficient stock; expected behavior defined above. Not executed on PostgreSQL/n8n/Airtable. Evidence and reciprocal test associations are reconciled in Test_and_Verification.xlsx; formal cases remain Not run. No external reference-repository material reused.

---

## 8. Current design gate and adoption decision

Current workflow versions, prepared behavior and exact configuration are listed in [Workflow design](Workflow_Design.md).

Verification records and their methods, versions and limitations are maintained in the testing workbook and accompanying evidence.

The current package is assembled and reviewed. The owner accepted the existing application screenshots and documented the absent Airtable/Telegram/Gmail/Drive views as final presentation limitations. Owner release approval remains pending. ISS-002 retains SQL setup prerequisites, ISS-003 the accepted manual-recovery hold, and ISS-004 academic/legal acceptance. Manual Phase 1 remains approved; P2-01/02/04 are conceptual and unimplemented, and P2-03 remains unapproved.

---

## 9. Customer/owner conversation evidence boundary

Current CS-01/MGR-01/MGR-03 candidates preserve their own-execution readback and journaled delivery guards. Their current native IDs, versions, source and behavior remain as the existing screen pack and JSON specify. Prepared RC-01 adds an independently hash-bound original-retention contract without weakening existing checks. Customer/owner identities, prepared reply/report/destination, original schedule/civil period and exact delivery semantics must reconstruct; never rerun a model to invent an original effect. No extra agent tool or authority is introduced. All prompts/models/parser schemas and deterministic analytics are unchanged.

Source references for this design review (2026-12-04): https://docs.n8n.io/workflows/settings/ ; https://docs.n8n.io/hosting/scaling/execution-data/ ; https://developers.google.com/workspace/drive/api/guides/create-file ; https://developers.google.com/workspace/drive/api/guides/manage-sharing ; https://requests.readthedocs.io/en/latest/user/advanced/#timeouts ; https://docs.streamlit.io/develop/api-reference/caching-and-state/st.session_state ; https://www.postgresql.org/docs/18/sql-grant.html . Hash binding and the manual matrix are original design choices; not vendor guarantees. No n8n/provider/model/account/SQL runtime was operated.

---


Workflow_Design.md §1/29 and Recovery_Release_Inventory_v0.3.json identify current native/helper hashes and the 17-workflow release. Earlier Consolidation, Phase1_Recovery and Owner_Mutations evidence remains historical with its original versions/outcomes; do not rewrite or recount it. Current n8n pack v0.6 has 17 canvases and 263 matching node panels. Current shared helpers use Recovery_Contract/Adapters/Manual_Recovery/Transaction_Planner v0.2 plus Stock_Alerts v0.1. Manual_Recovery_Provisioning_v0.1.sql and Recovery_Boundary_v0.1.js are retained unchanged.


---

## 10. React interface and API migration

The 6 December 2026 rebuild retains the approved Dashboard visual language across all eight pages. A connected build uses only `/api/session`, `/api/action` and `/api/logout`, served by the Python process with static assets. The server wraps the original byte-identical gateway/client and pending-mutation classes. It adds HTTP session, CSRF/origin/body/host checks, a per-session lock and default-off live configuration. No direct browser provider key is supplied.

A separately hosted review build uses browser-local sample records; it is a UI exercise, not a deployed n8n backend. The connected local default uses the original Python isolated gateway. Both have bounded fixture answers and no real model/payment/document delivery. The API process stores local sessions in memory; restart/re-authentication requires saved-receipt/manual recovery where an outcome is uncertain. Do not treat the local acknowledgement as server-side reconciliation. The local launcher binds loopback with one worker. Real OIDC/HTTPS hosting, provider credentials, account permissions and full integration remain unverified.

Sources checked 2026-12-06: https://react.dev/learn ; https://www.typescriptlang.org/docs/handbook/react.html ; https://vite.dev/guide/ ; https://fastapi.tiangolo.com/tutorial/testing/ ; https://starlette.dev/middleware/ ; https://docs.authlib.org/en/latest/oauth2/client/web/ . Source review, static build and isolated API/browser checks are distinct evidence.


---

## Presentation correction, 6 December 2026

The current n8n visual pack is v0.6. All17 canvases and263 node panels use plain configuration views without repeated presentation warnings. Exact workflow/node/configuration source is unchanged. Detailed methodology and execution limits remain in the testing records. The existing nine web application screenshots are accepted for the demonstration; no additional owner screenshot walkthrough is required. See Presentation_Cleanup_Verification_v0.1.json.
