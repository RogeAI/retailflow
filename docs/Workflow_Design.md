# RetailFlow – Workflow design

| Document control | Value |
|---|---|
| Version | 0.38 |
| Date | 2026-12-06 |
| Status | Prepared design; existing functional gaps corrected; release review pending |
| Scope | Prepared implementation; inactive native workflow candidates and labelled design views |

## 1. Current implementation and authority

The existing ISS-005 low-stock and ISS-008 reply-review gaps are corrected in the prepared implementation. Workflow_Design.md §29 specifies the exact paths, trust boundaries, defaults and necessity of the additions. There are 17 inactive workflows, 263 nodes, 103 Code nodes, 335 connections and 19 native types; nine business tables and application v0.4 remain. Six workflow files change; eleven are byte-identical. Fifteen necessary nodes and 30,595 embedded JavaScript characters complete the missing paths; no new workflow, table, service, model, public application action or application dependency.

Gap_Correction_Verification_v0.1.json records 43 targeted check IDs: 41 local functional/logical observations (including two affected existing regression groups) and two integration-static checks. Four authoritative checks and three cross-artifact static checks bring the addition to 50 evidence records. Workbook v0.40 retains 931 earlier observations unchanged and now holds 981 records, 850 recorded local functional passes, 99 reconciled requirement mappings, 30 formal cases Not run, ten open risks and three open issues. These are accumulated records across versions, not a current end-to-end pass rate. No native import, engine/provider/SQL/UI execution or real sender authentication was demonstrated.

The current package is assembled and reviewed. The owner accepted the existing application screenshots and documented the absent Airtable/Telegram/Gmail/Drive views as final presentation limitations. Owner release approval remains pending. ISS-002 retains SQL setup prerequisites, ISS-003 the accepted manual-recovery hold, and ISS-004 academic/legal acceptance. Manual Phase 1 remains approved; P2-01/02/04 are conceptual and unimplemented, and P2-03 remains unapproved.

Exact current fields, defaults, IDs, graphs and Code are the named native JSON and matching n8n pack v0.6. Sections 2–22 retain the underlying component contracts and dated predecessor evidence; current release and §29 take precedence over predecessor counts, graph descriptions and verification limitations subsequently resolved. Never reinterpret a partial old journal original with a newer release.

| Current native file | Nodes | Correction scope |
|---|---:|---|
| WF-APP-01_v0.11.json | 35 | Affected correction |
| WF-CORE-01_v0.2.json | 9 | Affected correction |
| WF-CS-01_v0.3.json | 21 | Retained exact source |
| WF-CS-02_v0.2.json | 10 | Retained exact source |
| WF-CS-03_v0.2.json | 10 | Retained exact source |
| WF-CS-04_v0.3.json | 14 | Retained exact source |
| WF-FIN-01_v0.1.json | 2 | Retained exact source |
| WF-FIN-02_v0.4.json | 13 | Affected correction |
| WF-FIN-03_v0.3.json | 19 | Retained exact source |
| WF-MGR-01_v0.4.json | 19 | Retained exact source |
| WF-MGR-02_v0.4.json | 10 | Retained exact source |
| WF-MGR-03_v0.5.json | 22 | Affected correction |
| WF-SAL-01_v0.5.json | 13 | Retained exact source |
| WF-SAL-02_v0.3.json | 19 | Retained exact source |
| WF-SAL-03_v0.5.json | 19 | Affected correction |
| WF-SAL-04_v0.4.json | 13 | Retained exact source |
| WF-SAL-05_v0.4.json | 15 | Affected correction |

---

## 2. Shared transaction, identity and trust-boundary contracts

Requirements NFR-01/02/03/05/07/08/10, ARCH-01/02/06/07/08/09, FIN-05, BR-FIN-06/08/09, SAL-09/10; risks RSK-02/03/04/06/08. A single persistent PostgreSQL row is the global mutex. Each call is a separate atomic database statement; external Airtable/Gmail/Drive operations are never part of a PostgreSQL transaction. Every protected read and write follows the same acquisition protocol. User/agent input cannot select SQL or call recovery. All trusted business workflows validate principal and payload before entering this component; only explicit allowlisted actions route to fixed SQL. No public trigger on WF-CORE-01.

The corresponding n8n canvas and node configuration views are supplied in assets/n8n/index.html.

Design representation; not captured n8n screenshot. Recovery is a separately authorized operator path using the recovery role; not an action in this dispatcher. Business caller pattern: validate and normalize -> acquire -> if acquired, read under lock and derive deterministic required plan -> freeze plan -> record intent -> provider action -> record confirmed -> repeat for planned steps -> check exact complete plan and business invariants -> finish. If acquisition busy/replayed/rejected/conflict/running, never enter provider branch. If any uncertain response, stop; hold where possible, retain lock, require manual recovery. No Retry On Fail for mutations or controller nodes. No automatic node retry after partial/unknown execution. No nested lock. Read-only snapshots use fresh request IDs; release only after verifying snapshot and no writes. Document rendering and AI inference outside critical section; final consent and send checks inside.

---

### 2.1 Credentials and hosting prerequisite (INT-03)

Use dedicated PostgreSQL database, schema erp_coord, provider supporting PostgreSQL 18 reference and durable storage, no restore/failover that silently loses active lock/journal while Airtable changes persist. Managed provider and exact minor still pending; actual data backup/restore must reconcile external data before resuming. No database provisioned. Proposed credential logical ID CRD-INT-03-01 (runtime): Host <POSTGRES_HOST>, Database <POSTGRES_DATABASE>, User <RUNTIME_LOGIN>, Password <SECRET>, SSL Require, Ignore SSL Issues off, Port <POSTGRES_PORT> (normally 5432), SSH Tunnel off unless provider requires an approved supported route. Separate recovery login outside regular workflow; schema owner not used by n8n. Restrict network access, verify certificate and hostname on selected provider; TLS behavior must be tested on actual n8n/provider. Do not include credentials in exports. Provision roles per Database_Design.md; grant only execute on acquire/freeze_plan/progress/finish to runtime; recovery role reads journal/locks and executes only recover, progress and finish; no acquire, freeze_plan or direct writes. No direct table access to runtime.

---

### 2.2 Node specifications and configuration panels

Node IDs are project design identifiers, not environment-generated IDs. The selected n8n@2.49.8 canonical registry and exact source/type-version map were verified in the retained native-source evidence. Current registry/static checks cover all 263 nodes and 19 types. Native package instantiation, imported UI behavior and SQL driver serialization remain unrun; do not describe source verification as a successful import.

| Node ID | Node name | Type / operation | Applicable settings |
|---|---|---|---|
| WF-CORE-01-N01 | Internal input | n8n-nodes-base.executeWorkflowTrigger | Explicit input schema; trusted callers only; one item |
| WF-CORE-01-N02 | Validate command | n8n-nodes-base.code | JavaScript; run once for all items; validate cardinality/action/parameters; no arbitrary SQL |
| WF-CORE-01-N03 | Route command | n8n-nodes-base.switch | Exact allowlisted action acquire/freeze_plan/progress/finish; fallback reject |
| WF-CORE-01-N04 | Acquire lock | n8n-nodes-base.postgres | Database / Execute Query; see panel below |
| WF-CORE-01-N05 | Record progress | n8n-nodes-base.postgres | Database / Execute Query; see panel below |
| WF-CORE-01-N06 | Finish operation | n8n-nodes-base.postgres | Database / Execute Query; only trusted validated complete-plan caller |
| WF-CORE-01-N07 | Normalize result | n8n-nodes-base.code | Return exactly one validated result object; malformed/empty result fail closed |
| WF-CORE-01-N08 | Reject invalid action | n8n-nodes-base.code | Controlled rejection, no DB or external call |
| WF-CORE-01-N09 | Freeze plan | n8n-nodes-base.postgres | Database / Execute Query, fixed query and parameter array; no provider effect |

Caller uses Execute Sub-workflow, database source, actual workflow ID placeholder <WF_CORE_01_PLATFORM_ID>, one item, wait for completion enabled; inputs explicitly mapped, no arbitrary payload spread. All Postgres nodes (N04/05/06/09) credential CRD-INT-03-01, operation executeQuery, constant SQL, Query Batching independently, Query Parameters expression array, connection timeout proposed 10 seconds (connection only, not query timeout), replace-empty-with-null off, Retry On Fail off, stop on errors; empty/unknown result means no permission to continue. Exact node fields, typeVersion and error output behavior must be verified before import-ready JSON. No manual execution instructions during preparation phase.

| Node | Fixed query | Ordered query parameters |
|---|---|---|
| N04 | SELECT erp_coord.acquire($1::uuid,$2::text,$3::text,$4::text,$5::uuid) AS result; | operationId, kind, principalScope, fingerprint, executionToken |
| N09 | SELECT erp_coord.freeze_plan($1::uuid,$2::uuid,$3::jsonb) AS result; | operationId, executionToken, planJson (serialized JSON string) |
| N05 | SELECT erp_coord.progress($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::text,$7::text) AS result; | operationId, executionToken, action, step, ref, digest, evidence |
| N06 | SELECT erp_coord.finish($1::uuid,$2::uuid,$3::text,$4::text,$5::text) AS result; | operationId, executionToken, outcome, resultRef, errorCode |

Representative N04 parameter panel / provisional JSON fragment (not a workflow export):```json
{
  "type": "n8n-nodes-base.postgres",
  "typeVersion": 2.6,
  "parameters": {
    "resource": "database",
    "operation": "executeQuery",
    "query": "SELECT erp_coord.acquire($1::uuid,$2::text,$3::text,$4::text,$5::uuid) AS result;",
    "options": {
      "queryBatching": "independently",
      "queryReplacement": "={{ [$json.operationId, $json.kind, $json.principalScope, $json.fingerprint, $json.executionToken] }}",
      "connectionTimeout": 10
    }
  },
  "retryOnFail": false
}
```
N09 expression: `={{ [$json.operationId,$json.executionToken,JSON.stringify($json.plan)] }}`. N05 expression: `={{ [$json.operationId,$json.executionToken,$json.action,$json.step,$json.ref,$json.digest,$json.evidence] }}`. N06 expression: `={{ [$json.operationId,$json.executionToken,$json.outcome,$json.resultRef,$json.errorCode] }}`. Optional values represented as explicit null; verify null preservation and array binding against target node schema. For hold, pass null for step/ref/digest/evidence as documented SQL ignores them; no provider action on hold. Never interpolate values into SQL. Normalizer checks N04 object status exactly in acquired/busy/running/recovery_required/succeeded/rejected/conflict; N09 text frozen/already_frozen; N05 text recorded/already_recorded/recovery_required; N06 text succeeded/rejected. Unknown, empty or multiple results are error, not authorization. Database driver may return JSON object or string; parse only valid JSON, then validate allowlisted keys/types. Do not expose raw DB errors or execution token to app/customer. Do not treat connection timeout as proof of non-effect. SQL and integration runtime remain untested.

---

### 2.3 Request identity and deterministic completion gate

Owner app generates one UUID per intentional mutation, stores it with the canonical submitted request and reuses it only on retry. Provider-triggered operations use a stable event identity derived from provider/account/operation/event, with UUID mapping (exact algorithm/fixtures pending; never generate a new ID each retry). Execution token is fresh crypto.randomUUID for each new attempt, not operation identity; recovery token separate. Opaque principal scope assigned by trusted authentication. Canonicalize validated payload only (whitelist fields, normalize quantities/order lines, use integer agorot and UTC timestamp strings, sort product lines before canonical serialization; preserve meaningful array order otherwise). No mutable provider metadata or execution token in fingerprint. Digest SHA-256 of canonical object containing schema version, kind, principalScope and normalized business input. n8n Cloud Code supports Node crypto; exact Code execution behavior and provider ID mapping still need verification. Hashes are pseudonymous, not anonymization; synthetic inputs only, restrict journal access and do not log raw request or hash. No external dependencies.

Exact pure helper code for normalizing JSON and checking completion (tested in local JavaScript isolate; this is not the full n8n node). In n8n trusted caller, call canonical after action-specific validation and use require('crypto').createHash('sha256').update(serialized,'utf8').digest('hex'); token from require('crypto').randomUUID(). The application may not supply a precomputed trusted fingerprint or expected step list. Plan is built from locked authoritative data and validated input, never model output. Required steps include optional low-stock tasks only when business policy requires them; the low-stock episode policy is now approved; technical persistence and recovery remain pending. ConfirmedSteps come only from positively confirmed provider effects and successful journal confirmation, or verified recovery evidence; never from the external request. If no step is needed, only explicit read-only snapshot may finish with an empty set; valid no-op business cases are handled by a definite rejection/no-effect outcome or existing terminal replay. For operations with optional writes, per-workflow specification must establish exact plan and invariants before coding; do not treat this common helper as complete business validation.

Exact JavaScript is supplied in the corresponding native workflow JSON and canonical helper source; the current artifact register identifies its version.

Revised SQL finish rejects omitted or unconfirmed entries from the frozen plan and incorrect ownership. The SQL cannot independently know whether the caller omitted a required business step when constructing the plan. The trusted caller MUST evaluate checkCompletion(...) === true using independently verified business invariants before issuing N06 succeeded. A failed gate retains lock and enters reconciliation, never success. On definitive pre-effect rejection verify no confirmed/unresolved side effects and call finish rejected. A partial effect cannot be marked rejected merely to clear the lock. Recovery operator must re-establish plan from durable records and validated request, compare all intended/confirmed effects, prove original execution/provider requests quiescent and authorize token transfer; ambiguous absence is not proof of non-effect. No automatic expiry/force unlock. This is an essential Phase 1 guard, not Phase 2.

---

### 2.4 Business caller invariants and protected effects

| Operation family | Required business evidence before successful finish |
|---|---|
| Customer/lead creation and update | Authorized owner, valid unique business identity, correct normalized input and links; consent checks as applicable |
| Lead conversion | Owner confirmation, correct customer identity, converted lead linked exactly once |
| Lead reply and sends | Provider event correlation, eligible lifecycle, consent, max one confirmed follow-up; no blind resend |
| Order create | Exact customer/product links, unique consolidated lines, captured prices/costs, stock available before reservation, totals/VAT and invoice series; Reserved only after all records verified |
| Order payment | Reserved, exact full amount, no other payment, one negative movement per item, tax invoice and receipt numbers, Paid status, stock/reservation invariants |
| Order cancel | Reserved and unpaid, owner authorized; Cancelled releases reservation once, physical stock unchanged; no automatic expiry |
| Replenish/adjust | Valid signed quantity, reason, physical stock >= active reservations; required low-stock task(s) per approved policy |
| Task and escalation | Authorized update/validated source, no duplicate open low-stock task; alert delivery separate |
| Document storage/send | Stable document ID and immutable number, verified pre-generated Drive ID/non-Workspace HTML content or confirmed message evidence; unknown send retains lock |
| Snapshot | Consistent data read under global lock, no external mutation, role-restricted output |

P2-01/02/04 approved deferrals remain in force. P2-03 remains unapproved; low-stock episode policy approved. Task creation may be needed on reserve/commit/stock adjustment; per-operation plan must use the actual locked threshold decision. No new data table or enterprise concurrency mechanism.

---

## 3. Low-stock episode contract

Approved SAL-10 episode rule (2026-11-29), with recovery-task completion approved 2026-12-05: every product, including first observation already at/below threshold, gets one task and one manager notification per episode. While still low, retain the marker even after owner completion/cancellation; do not recreate the task or alert. On verified recovery above threshold, complete only that episode’s matching Open/In progress task, then clear its product marker. Preserve terminal tasks, all history and AlertStatus. A subsequent low creates a distinct episode/task/notification. Marker/task mismatch or uncertain effects stop for manual reconciliation; no blind resend or unsafe unlock.

Products.LowStockEpisodeID stores the triggering operation UUID while low, cleared on recovery above threshold. Tasks.SourceReference uses LOW_STOCK:<ProductID>:<episode UUID>; retain task history, unique episode reference, stable task ID generated deterministically per product and episode (UUIDv5 namespace cd64f1b8-e5d8-4b8a-9207-2c5750953d1b over canonical [low-stock-task, product ID, episode UUID]). Tasks.AlertStatus is Pending or Sent for low-stock tasks only; blank for others. These two fields preserve durable state without a tenth table or duplicate stock balance. All marker/task writes journaled under global lock; before any write compute exact plan from consistent pre-operation state and intended post-operation availability. Freeze complete immutable plan before first external mutation (§4 and revised database SQL; verification pending). Reset on cancellation/replenishment/adjustment when appropriate; payment normally keeps availability unchanged. First observation reconciliation also follows lock and plan. On marker/task mismatch stop, inspect history; no guessing or blind initialization.

After financial/inventory commit, trusted alert.low_stock operation acquires controller ownership, reads matching task and episode reference, checks AlertStatus Pending; records SEND_ALERT intent before Telegram sendMessage to allowlisted manager chat, verifies successful Message response, records confirmed, then journals ALERT_SENT update of Tasks.AlertStatus=Sent and verifies. Task status does not control notification delivery. Pending may be picked up by immediate dispatch or a proposed fallback scan in the existing 08:00 manager workflow; no new workflow or extra reminder. If task already Sent or operation succeeded, do not send again. Stable notification operation ID derived from task/episode key (exact derivation to verify). A timeout after dispatch is uncertain: hold global lock and reconcile actual provider evidence; a Pending marker alone is not proof of non-delivery. If stock has since recovered but an unsent confirmed episode remains, the proposed message includes episode history and current availability; no stale claim. Automatic completion on recovery and pending-alert fallback are technical design choices, not separately approved user decisions. Required complete expected step plan must be frozen before effects; proposed SQL now includes the mechanism, but engine and workflow verification remain open.

Exact JavaScript is supplied in the corresponding native workflow JSON and canonical helper source; the current artifact register identifies its version.

The helper uses pre-operation authoritative stock and intended post-operation stock, unique task record for current episode, stable validated operation UUID. Caller must independently verify uniqueness across task history, no orphan active tasks when marker is blank, correct links and state, and complete durable plan. The function is a deterministic decision helper, not the Airtable mutation/alert workflow. On any inconsistency, no mutation or success response. In partial recovery use the original persisted plan, not a new plan from changed stock. The revised expectedSteps and checkCompletion in §2.3 now include marker/reset/close steps for create/pay/cancel/replenish/adjust and a separate alert.low_stock completion path. Core-model results in §23 refer to the original helper revision; affected paths are rechecked here, not counted as runtime evidence.

Sources checked 2026-11-29: https://support.airtable.com/articles/4808831313-supported-field-types-in-airtable-overview (single line text and single select API representations); https://core.telegram.org/bots/api#sendmessage (successful send returns Message, no request-idempotency key in listed parameters). Platform field setup, exact node schemas and send/timeout recovery need validation. Actual offline checks against the exact proposed helper and revised completion logic:
| ID | Check | Result |
|---|---|---|
| LOW-MODEL-01 | Exact threshold crossing creates stable task and marker | Pass |
| LOW-MODEL-02 | First observation already low opens episode | Pass |
| LOW-MODEL-03 | Repeated low stock creates no new steps | Pass |
| LOW-MODEL-04 | Completed task while low still suppresses duplicate alert | Pass |
| LOW-MODEL-05 | Recovery closes open task and clears marker | Pass |
| LOW-MODEL-06 | Completed task not closed again; subsequent drop gets new episode | Pass |
| LOW-MODEL-07 | Inconsistent marker/task and invalid stock fail closed | Pass |
| LOW-MODEL-08 | Cancellation and replenishment plan includes reset steps | Pass |
| LOW-MODEL-09 | Reject missing marker, incomplete or foreign episode steps | Pass |
| LOW-MODEL-10 | Separate notification completion requires sent marker | Pass |

No SQL engine, n8n, Airtable or Telegram execution. Gate remains blocked by full plan persistence, version-specific schema, role/parameter and provider validation. No additional approved Phase 2 deferral.

---

## 4. Frozen plans and recovery invariants

The immutable expected-step plan is now part of the proposed controller implementation, not a new business table. Each entry is {step, ref, digest}; ordered array, max 64 entries, unique step codes, opaque stable reference, v2 SHA-256 of canonical {contextDigest,effect}, where contextDigest hashes exact retained-original bytes and effect contains original semantic values/business IDs; legacy raw hashes remain internal validators only. Before first external mutation, acquire lock, read consistent snapshot, compute all required steps and exact intended effects, compare plan names/order to deterministic required-step logic, then call freeze_plan. For links to rows not yet created, hash semantic business IDs, resolve actual rec IDs after confirmed unique lookup and verify the linkage; do not hash unknown provider IDs. Choose document numbers, financial amounts and effective timestamps before freezing, not after a partial write. Acquire returns effectiveAt from the durable lock's initial acquired_at; recovery preserves it. Pre-generate Drive IDs before freezing; actual message IDs are evidence, not planned identity. Plan stores no raw payloads, customer details, prices or financial amounts; digest is pseudonymous, not anonymization. A hash verifies reconstructed values but cannot reconstruct them: retain the authorized original validated request and necessary business snapshot/evidence in appropriate restricted business records or owner-controlled recovery material; if they cannot be recovered and matched, retain lock and escalate. Full exact per-operation reconstruction and provider quiescence remain subject to design verification and later deployment checks. No automatic compensation or unsafe retry.

Normal path: acquire → freeze_plan → progress intent (step/ref/digest) → provider effect and authoritative verification → progress confirmed (same identity + opaque evidence reference) → next step → verify business invariants → finish. The SQL rejects missing/extra steps, wrong digest/ref, out-of-order intent, unconfirmed effects, and an unfrozen success, with one exception for explicit pre-effect rejection. Read-only snapshot freezes [] before success. A known no-effect rejected operation can finish rejected without a plan; no confirmed or unresolved effects. On retry, already_recorded is not authorization to call provider; already_frozen is only acceptable during verified recovery inspection, not a blind restart. Record not_applied only after definitive evidence and quiescence, then retry same intended digest/reference. Unknown response: retain lock; a recovery-only operator proves previous execution/provider quiescence before token transfer, reads original frozen plan and steps, verifies missing evidence and compares reconstructed digests. No elapsed-time takeover. No raw evidence payload in journal; store opaque evidence locator and verify actual evidence independently. SQL does not itself establish the correct business plan, valid evidence, provider side effect or external authorization; trusted callers still must verify them.

Controller model source (offline abstraction, not production SQL or workflow):
Exact JavaScript is supplied in the corresponding native workflow JSON and canonical helper source; the current artifact register identifies its version.

Actual checks executed 2026-11-29 in local JavaScript isolate:
| ID | Check | Result |
|---|---|---|
| PLAN-MODEL-01 | Unfrozen operation cannot write or succeed | Pass |
| PLAN-MODEL-02 | Wrong owner cannot freeze and invalid or empty mutation plan rejected | Pass |
| PLAN-MODEL-03 | Plan immutable even after ownership transfer | Pass |
| PLAN-MODEL-04 | Unknown, wrong ref/digest and out-of-order effect denied | Pass |
| PLAN-MODEL-05 | Intent cannot be replayed as a new authorization | Pass |
| PLAN-MODEL-06 | Incomplete plan and partial confirmed rejection retain lock | Pass |
| PLAN-MODEL-07 | Ordered full confirmed plan succeeds and releases | Pass |
| PLAN-MODEL-08 | Non-effect requires evidence and same original digest on retry | Pass |
| PLAN-MODEL-09 | No-op read empty plan; pre-effect rejection allowed | Pass |
| PLAN-MODEL-10 | Ambiguous outcome cannot transfer on elapsed time alone | Pass |

Authoritative research: https://www.postgresql.org/docs/18/functions-json.html (JSONB array, type and object processing); https://www.postgresql.org/docs/18/queries-table-expressions.html (WITH ORDINALITY); https://www.postgresql.org/docs/18/sql-createfunction.html (secure search_path, revoke PUBLIC privilege); https://www.postgresql.org/docs/18/plpgsql-control-structures.html (loops and transaction errors). All accessed 2026-11-29. The design now has five controller functions and nine proposed dispatcher nodes. SQL structural checks: five functions, ten dollar delimiters, fixed singleton mutex, immutable freeze, order and ref/digest guards, completion guard, existing revoke/recovery rules. No SQL parser/engine available; no n8n execution or release-specific node schema verification. These 10 model checks supplement prior 46; they do not prove SQL semantics, provider behavior, data restoration, or implementation readiness. Exact per-operation plan construction, stable notification ID, role and parameter validation, and first-observation recovery remain open.

---

## 5. Deterministic quote service

### 5.1 WF-FIN-01 candidate v0.1

Prepared files in this directory:

The parent WF-SAL-05 must own the lock, authenticate, validate the customer and obtain the complete authoritative normalized catalogue/availability snapshot. This calculation-only child never acquires a nested lock, reads/writes a database, calls an AI or sends a financial document. N03 return is folded into N02, since an additional Set/Code node adds no required behavior.

| Project node | Platform type | Candidate typeVersion | Configuration |
|---|---|---:|---|
| WF-FIN-01-N01 | n8n-nodes-base.executeWorkflowTrigger | 1.2 | Input data mode Accept all data (inputSource=passthrough); only the trusted internal parent may call. |
| WF-FIN-01-N02 | n8n-nodes-base.code | 2 | Run Once for All Items; JavaScript; jsCode exactly as exported; Retry On Fail false. One result item. |

The two node UUIDs and main connection are in the export. Generated UUIDs are project artifact identities, not runtime-assigned workflow IDs. The parent Execute Sub-workflow must wait for completion and pass exactly one item, with lines (1–100 raw order line objects containing only productId and quantity), products (exact three known product IDs with status, physical, reserved, price and cost), and vatBps (1800 fixed approved baseline). All product records checked, including those not requested; prices/costs in ILS as decimal values, output in safe integer agorot. Client/customer/model must not supply the trusted catalogue, costs, tax rate or stock. Pass-through trigger is chosen to avoid speculative schema serialization; exact payload validation occurs in the Code node. Caller authorization and actual workflow permission restrictions remain required; pass-through is not an authentication control.

Output contract: one item with status, errorCode, data. ok returns captured normalized lines and subtotalAg/vatAg/totalAg/costAg/grossProfitAg/vatBps; rejected returns a known input/business error and null data; unavailable returns an integrity/configuration or calculation failure and null data. Parent must validate the response, verify all authoritative data and complete expected effects before reservation, release on definite pre-effect rejection only, never treat unavailable/unknown as success. All prices/costs are internal; do not forward private cost output to customer. No payment request, stock mutation or invoice numbering executed by this child; parent uses the result to prepare the corresponding frozen plan. The 18% VAT is an educational baseline, future rate changes require controlled revision and regression.

Synthetic fixture: one monitor and two keyboards; net 777.00 ILS, VAT 139.86, gross 916.86, cost 440.00, projected gross profit 337.00 (recognized only after completed paid order). The result was obtained by executing the exact embedded JS using a simulated one-item $input.all() interface, not through n8n.

### 5.2 Verification and source record

Authoritative source review 2026-11-29: https://www.npmjs.com/package/n8n-nodes-base?activeTab=versions and https://github.com/n8n-io/n8n/releases list stable reference 2.49.8; current official source https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/ExecuteWorkflow/ExecuteWorkflowTrigger/ExecuteWorkflowTrigger.node.ts and https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Code/Code.node.ts support the selected candidate trigger/Code versions and inputSource/mode/language/jsCode patterns. Exact tagged source and versioned CDN retrieval failed. Current-source verification is partial, not confirmation for exact target release. No live workflow import/run. 

Static check: JSON parses, two unique UUIDs, correct main connection, inactive, credential-free, code and configuration consistent; artifact JSON readback and synthetic fixture replay matched. SVG created as original XML source and its file existence/size verified; connector cannot retrieve SVG text/preview, so rendered visual readback remains pending. Exact embedded code functional checks:
| ID | Scope | Result |
|---|---|---|
| JSON-FIN-01 | Exact exported code returns correct synthetic order | Pass |
| JSON-FIN-02 | Duplicate product lines consolidated | Pass |
| JSON-FIN-03 | Reject insufficient stock after reservations | Pass |
| JSON-FIN-04 | Reject inactive catalogue product | Pass |
| JSON-FIN-05 | Reject injected fields and invalid quantity | Pass |
| JSON-FIN-06 | Fail closed on missing catalogue or invalid VAT | Pass |
| JSON-FIN-07 | Fail closed on corrupt unused product and invalid money | Pass |
| JSON-FIN-08 | One-item contract enforced | Pass |
| JSON-FIN-09 | Half-up VAT and safe JSON output | Pass |
| JSON-FIN-10 | Unsafe integer arithmetic rejected | Pass |

All checks are limited to the declared offline scope. Source retrieval limitation, exact node schema, parent workflow/data adapter, security, integration and runtime verification remain open. No workflow technical approval or imported runtime claim.

---

## 6. Operational controller

### 6.1 Artifact register

SQL authority remains Database_Design.md; no SQL or business-schema change. The child accepts one command from a trusted parent and never exposes an HTTP trigger. The parent authenticates, constructs opaque operation identity, acquires lock, reads authoritative data, derives and freezes complete plan, verifies each external effect, and finishes. Recovery-only recover() is deliberately excluded from dispatch. Only positive command-specific outcomes authorize the corresponding next caller step. Empty/malformed response, node error or timeout is unknown, never authorization. No automatic retry, no force release.

| Project node | Candidate type/version | Configuration |
|---|---|---|
| N01 Internal input | executeWorkflowTrigger 1.2 | inputSource passthrough; one internal item |
| N02 Validate command | code 2 | JavaScript, run once for all items; strict field/type/length/UUID/plan validation; emits only route and argument array, or route 4 without arguments |
| N03 Route command | switch 3.2 | expression mode, numberOutputs 5, output ={{ $json.route }} |
| N04 Acquire lock | postgres 2.6 | route 0; fixed acquire statement, 5 ordered arguments |
| N09 Freeze plan | postgres 2.6 | route 1; fixed freeze_plan statement, 3 arguments; plan JSON serialized as one value |
| N05 Record progress | postgres 2.6 | route 2; fixed progress statement, 7 arguments including explicit nullable fields |
| N06 Finish operation | postgres 2.6 | route 3; fixed finish statement, 5 arguments |
| N08 Reject invalid command | code 2 | route 4, constant invalid_request response; replaces proposed Set node with equally small deterministic Code node; no external calls |
| N07 Normalize result | code 2 | each Postgres branch returns one row; allowlist command-specific results, reject unexpected fields or malformed outputs |

Each Postgres node uses database/executeQuery, queryBatching independently, queryReplacement expression ={{ $json.args }}, proposed connectionTimeout 10 seconds, retryOnFail false, default stop-on-error. Assign CRD-INT-03-01 manually only in an approved environment. Each SELECT includes a constant command label alongside the fixed function result to allow unambiguous normalization; this is not a new SQL function or change to its signature. The actual node fields, null/array binding and error behavior are not verified against the exact target. Strict input bounds do not prove safe SQL parameter handling; no arbitrary query strings, no dynamic SQL and no raw model data allowed.

The result normalizer returns {status,result}. Acquire returns a validated result object including effectiveAt only when acquired, or appropriate busy/running/recovery/conflict/terminal result; other commands return validated status with null result. invalid_request means no database branch invoked by the candidate validation logic, not a guarantee about a preceding caller operation. outcome_unknown or workflow failure means stop and reconcile. Only recorded authorizes a new external intent; already_recorded never authorizes blind replay. Caller still verifies role, exact complete expected plan and business evidence, not just this dispatcher.

### 6.2 Verification record

Sources reviewed 2026-11-29: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Postgres/Postgres.node.ts ; https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Postgres/v2/actions/database/executeQuery.operation.ts ; https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Postgres/v2/helpers/utils.ts ; https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Switch/V3/SwitchV3.node.ts ; https://github.com/n8n-io/n8n-docs/blob/main/docs/integrations/builtin/app-nodes/n8n-nodes-base.postgres/README.md . Current-source retrieval supports the candidate expression-mode Switch and array query parameters; exact n8n 2.49.8 tagged source retrieval failed. Current source explicitly indicates changes in later Postgres node versions for missing/null parameter handling and safe query formatting. Do not assume those safeguards exist in candidate 2.6. Actual safe parameter handling, explicit null preservation, JSONB cast, privilege boundaries and selected version compatibility must be tested before approval; evaluate a supported secure version if the candidate cannot satisfy them. SQL engine and provider roles remain unverified.

Actual checks of exact embedded validator and normalizer in simulated one-item $input.all(), plus one structural check:
| ID | Scope | Level | Result |
|---|---|---|---|
| JSON-CORE-01 | Acquire maps fixed 5 arguments | Functional / logical | Pass |
| JSON-CORE-02 | Freeze serializes one JSON plan argument | Functional / logical | Pass |
| JSON-CORE-03 | Progress preserves explicit null and seven positional values | Functional / logical | Pass |
| JSON-CORE-04 | Hold uses four explicit null values | Functional / logical | Pass |
| JSON-CORE-05 | Finish accepts correct success/rejection arguments | Functional / logical | Pass |
| JSON-CORE-06 | Unknown command, recovery, injected SQL and invalid ID blocked | Functional / logical | Pass |
| JSON-CORE-07 | Duplicate/malformed plan and invalid digest blocked | Functional / logical | Pass |
| JSON-CORE-08 | Invalid evidence and illegal finish blocked | Functional / logical | Pass |
| JSON-CORE-09 | Invalid item count rejects before database | Functional / logical | Pass |
| JSON-CORE-10 | Acquired response requires exact effective timestamp | Functional / logical | Pass |
| JSON-CORE-11 | Replay and busy never become acquired | Functional / logical | Pass |
| JSON-CORE-12 | Only exact action-specific results accepted | Functional / logical | Pass |
| JSON-CORE-13 | Unexpected DB fields and empty/multiple outputs fail closed | Functional / logical | Pass |
| JSON-CORE-14 | Fixed queries, arity, topology, credential omission and inactive artifact | Static | Pass |

Readback: JSON parsed; nine unique node IDs, five output ports, inactive and credential-free, saved command fixtures and acquired response reproduced exactly. SVG location and size verified, rendered preview not inspected. No actual Switch routing execution, Postgres query binding, SQL execution, n8n import or external call occurred. Thirteen functional/logical checks added to historical 119, plus one separately identified static check. No technical gate passed.

---

## 7. Canonical transaction planner

### 7.1 Implementation artifact and integration boundary

[Transaction_Planner_v0.2.js](../workflows/lib/Transaction_Planner_v0.2.js) is a shared working Code-node component for WF-SAL-05 and WF-FIN-02, not a standalone n8n workflow. [Transaction_Planner_Verification_v0.1.json](../testing/evidence/Transaction_Planner_Verification_v0.1.json) contains the synthetic order and payment inputs, exact expected outputs and executed pure-planning checks. The two previous full JSON candidates remain unchanged (2/17). Do not count this source fragment as a complete parent workflow or import-ready export.

The authenticated parent obtains the exclusive CORE lock and its effectiveAt, reads a complete authoritative Airtable snapshot, validates link cardinalities and record types, calls FIN-01 on the authoritative catalogue for order pricing, and constructs the original ordered semantic effect list using the shared planner. The planner reuses the existing approved financial helper to cross-check totals and stock; the parent must compare its FIN-01 result to the planner before freezing. During final export generation reuse one controlled helper source; do not maintain divergent price/tax formula copies. Run Once for All Items, one trusted input item, candidate Code v2. The commented n8n wrapper uses require('crypto') and compileTransaction. No HTTP/database access from this component; no credentials or public trigger.

Input: operationId, kind, payload, effectiveAt, snapshot. Payload exactly the five approved owner mutation contracts (§22 and §22). Snapshot complete=true may only be set by a trusted adapter after complete pagination and link/status/amount verification under lock. Never accept an externally asserted complete flag or raw business state from the UI/agent. The supplied normalized fixture contract is:

| Array | Required normalized properties |
|---|---|
| products | id, status, priceAg, costAg, threshold, episode (UUID or null) |
| customers | id |
| orders | id, customerId, status, subtotalAg, vatAg, totalAg, vatBps |
| items | id, orderId, productId, quantity, priceAg, costAg |
| payments | id, orderId, status, amountAg |
| movements | id, productId, delta, type, itemId (or null) |
| documents | id, orderId, type, number, paymentId (or null), amountAg, vatAg, totalAg |
| tasks | id, sourceRef, status, alertStatus |

All links use business IDs in this representation, not provider record IDs. Validate all unique primary keys, linked record identities and complete records. This code checks seed and sale movement integrity, paid/reserved order consistency, exact financial amounts, document set and independent unique number series, stock constraints and changed-product episode coherence. Actual adapter must also verify all omitted raw field types, dates, statuses, reference history, true authoritative completeness and permission boundaries. The fixed synthetic catalogue comprises exactly three approved products and one +100 Initial movement per product.

Output resultRef, effects, postStock and frozenPlan (compileTransaction wrapper). Each effect contains step, table, mode create/update, ref, fields, links and before. Monetary values in currency fields remain integer agorot until the provider adapter converts to ILS; VATRate is percentage points, quantity and document number are integers. Link field values in links are logical stable business IDs; immediately before write resolve each to the unique authoritative record ID and use a one-element linked-record array. Omit optional null links on create; explicitly clear LowStockEpisodeID on reset, verifying actual blank/null normalization. Never send integer agorot as ILS or semantic IDs as Airtable linked-record IDs. Create records via fixed table mapping and typecast false; updates require unique matching record, before-state confirmation and field allowlist. For every step journal intent with expected digest, execute single effect, verify exact readback values and links, record confirmed evidence, then continue. Handle 429 pacing and unknown outcomes per existing controller; no blind retry or auto-unlock. Rate limit 5 requests/sec/base; maintain conservative pacing and complete pagination. Current official Airtable create and field model documented; exact update-record endpoint retrieval failed, verify before parent export. Provider adapter/executor, required before-state validation, final invariants and complete orchestration remain pending.

### 7.2 Operation and recovery plan

| Action | Ordered primary effects (before optional episode steps) |
|---|---|
| order.create | ORDER_HEADER Preparing, ITEM_<product> sorted, INVOICE, ORDER_RESERVED |
| order.pay | PAYMENT, SALE_<product> sorted, TAX_INVOICE, RECEIPT, ORDER_PAID |
| order.cancel | ORDER_CANCELLED only |
| inventory.replenish / inventory.adjust | MOVEMENT_<product> |

Low-stock episode steps are appended in product order: TASK then MARK on crossing/first observation; CLOSE (if still open) then CLEAR on recovery above threshold; no new effect while an episode persists. Marker and task are validated; inconsistent state blocks. The implementation choice to avoid starting new low-stock episodes for inactive products is proposed, not a separately approved business requirement. Automatic closure on recovery remains the previously disclosed proposed detail. First-observation reconciliation for untouched products, alert dispatch/recovery and exact episode source uniqueness across all task history need additional implementation checks. Payment normally preserves available stock. No automatic reservation expiry. Creation collision, duplicate sale/payment, malformed order/document sets, invalid quantities/amounts or incomplete snapshot fail before any planned external effect. Thrown error must be classified by trusted parent: definite business rejection can finish rejected only after confirming no prior effects; data-integrity/unknown failure must fail closed. Do not convert all exceptions into successful rejection/release.

Freeze step/ref/digest only in existing operational journal. Digest = SHA-256 of canonical JSON of the whole semantic effect (including before-state fields and logical links). Use native crypto, not custom hash math; the actual compile wrapper remains untested in target n8n. Proposed namespace cd64f1b8-e5d8-4b8a-9207-2c5750953d1b for UUIDv5 low-stock task IDs, canonical UTF-8 name ["low-stock-task",productId,episodeId]. UUIDv5 for identity, not security. No task duplication on same episode; separate alert event UUIDv5 derives from the stable low-stock task identity in §29. Store original validated request and necessary pre-write evidence under authorized restricted recovery procedure. Digest does not reconstruct original values; if exact plan cannot be restored after partial writes, hold and escalate. No new database table or raw business payload in PostgreSQL. 

### 7.3 Verification record

Authoritative sources checked 2026-11-29: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.code/ (Code mode/Node.js; earlier path redirected to not found); https://airtable.com/developers/web/api/create-records (single create, typecast and possible partial/redacted response); https://airtable.com/developers/web/api/field-model (linked-record arrays, one-record preference not a strict cardinality constraint); https://support.airtable.com/articles/7735693959-Managing-API-call-limits-in-Airtable (pagination and rate limits); https://www.rfc-editor.org/rfc/rfc9562.html §22/A.4 (UUIDv5). Exact update endpoint retrieval failed; exact n8n 2.49.8 source, crypto/Buffer availability in target runner and Postgres driver/SQL/role remain unverified. No external calls.

Exact planning source run in local JavaScript isolate, deterministic injected UUID fixture and fixed digest stub for shape checks; no actual hash calculation in these sixteen assertions:
| ID | Check | Result |
|---|---|---|
| TXPLAN-01 | Order exact header, consolidated lines, invoice and reserved sequence | Pass |
| TXPLAN-02 | New order reserves without sale or payment effects | Pass |
| TXPLAN-03 | Order duplicate lines normalize to same plan | Pass |
| TXPLAN-04 | Full payment creates one payment, per-line sale, two document types then Paid | Pass |
| TXPLAN-05 | Payment preserves available and uses captured costs/prices | Pass |
| TXPLAN-06 | Unpaid cancellation releases reservation without movement | Pass |
| TXPLAN-07 | Wrong amount and oversell rejected before plan | Pass |
| TXPLAN-08 | Duplicate payment and uncommitted order fail closed | Pass |
| TXPLAN-09 | Invalid or missing document totals and duplicate numbering blocked | Pass |
| TXPLAN-10 | Adjustment reaching threshold creates exactly one episode task and marker | Pass |
| TXPLAN-11 | Completed task while still low does not reopen | Pass |
| TXPLAN-12 | Replenishment clears episode above threshold | Pass |
| TXPLAN-13 | Adjustment cannot consume reserved inventory | Pass |
| TXPLAN-14 | Stable create key collision and incomplete snapshot blocked | Pass |
| TXPLAN-15 | Canonical effect serialization stable, plan structure and digest guard | Pass |
| TXPLAN-16 | Orphaned sale movement and invalid customer link rejected | Pass |

Readback: source parsed, order and payment fixtures replayed exactly, 16 result rows verified. Separately ran the UUIDv5 function reproduced from the saved source in local Node v22.16.0: RFC A.4 result 2ed6657d-e927-568b-95e1-2665a8aea6a2; proposed project task UUID for PRD-001 / episode 12345678-1234-4abc-8abc-1234567890ab = 987b6fec-1709-56c8-a7ef-3acbd9d2594e, matched independently by Python uuid.uuid5. Node SHA-256('abc') = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad, matched Python hashlib. This verifies native primitives in local environment, not the integrated compileTransaction wrapper or n8n runner. Record 16 new functional planning checks, one static/readback check, one authoritative source check (partial), and separate crypto primitive evidence. Technical approval NOT PASSED.

---

## 8. Airtable adapter

### 8.1 Artifact and mapping boundary

[Airtable_Transaction_Adapter_v0.1.js](../workflows/lib/Airtable_Transaction_Adapter_v0.1.js) is a shared internal Code component for WF-SAL-05 and WF-FIN-02. It does not issue HTTP requests. [Airtable_Transaction_Adapter_Verification_v0.1.json](../testing/evidence/Airtable_Transaction_Adapter_Verification_v0.1.json) contains the synthetic pages, normalized snapshot, planned effect, mapped request and confirmed-readback fixture. [Transaction_Adapter_Chain_Verification_v0.1.json](../testing/evidence/Transaction_Adapter_Chain_Verification_v0.1.json) records six additional mock integration checks with the actual saved planner and adapter. These are implementation component and evidence artifacts, not additional complete workflow exports (still 2/17).

Trusted config supplies one base ID and eight unique fixed table IDs matching the transaction-related tables in Database_Design.md. Leads are not required for these five mutation kinds; no ninth table is removed from the approved database. No arbitrary URL, table, formula or credentials from user/model. Use n8n HTTP Request with server-held Airtable PAT (data.records:read/write in restricted base; actual permissions pending), TLS validation enabled, redirects disabled, one request per effect, no automatic mutation retry. Candidate UI settings: method GET/POST/PATCH as generated; URL from validated fixed base/table/record IDs; send query as JSON for reads, body as JSON for writes, return status/body, JSON response, handle all HTTP errors explicitly; exact release-specific serialized options remain unverified. Do not interpret Never Error as success. Transport must bind request/response metadata to the actual issued call; synthetic wrappers are not proof of an actual request. No credentials in source.

Initial snapshot: list all eight tables without filter/view/field truncation, pageSize 100, returnFieldsByFieldId false, follow opaque offset until absent. collect() validates exact request metadata, HTTP 200, page length and complete offset chain, repeated offsets, duplicate provider IDs, redaction/partial details and duplicate business IDs. Missing tables/fields/links fail closed; normalize() checks approved types, converts ILS currency to integer agorot, VAT percentage points to basis points, validates line totals, required one-record links, optional empty links, sale link/reason rules, document link presence and low-stock source uniqueness. The normalized snapshot matches §7.1 and feeds the saved planner. It does not itself establish provider completeness, correct credentials, actual timestamp/calendar strictness, all schema and link semantics, or exclusive lock ownership; trusted transport and planner checks remain mandatory. All raw/normalized data stays inside the trusted parent.

### 8.2 Effect preparation and confirmation

prepare() accepts the next original semantic effect, corresponding frozen step/ref/digest, current complete page evidence and trusted native SHA-256 implementation. Check digest over existing canonical effect; match exact step-specific operation, field set, link set and required before-state, reject arbitrary fields, unsupported step/table, creation collision, wrong record or episode target. Resolve stable business references to unique Airtable rec IDs and write linked record fields as one-element arrays. Convert money to ILS only at boundary and check roundtrip; use typecast false, POST single record with fields for create; PATCH existing record URL with fields for update. Keep percentage-point VAT and integer quantities as appropriate. Use null for clearing the text marker in the proposed request and normalize absent/blank readback; actual Airtable clearing must be verified.

Parent must first ensure acquired ownership and a complete frozen plan with all expected effects, then for each step obtain fresh authoritative evidence, prepare request, record intent through CORE and only execute if status recorded. After positive HTTP result, correlate response to exact issued prepared request, obtain fresh independent GET of record ID and complete table pages, call verify() to require the same stable ID/provider ID, exact values and links in response, GET and list. The returned opaque record ID is a candidate evidence locator, not proof by itself; persist the actual observation under restricted owner-authorized recovery procedure before confirming. Acknowledged response alone insufficient. verify() relies on trusted parent to bind the original prepared request and transport evidence; this correlation and original-plan reconstruction are not yet implemented as a complete production executor. On timeout, 429, redaction, partial result, mismatched readback or any uncertain mutation outcome, stop later writes and retain lock for recovery. Do not treat a non-200 or absence as definitive non-effect without documented evidence. No blind resend. For provider rate limits, respect 5 requests/second/base and 30-second cooldown on per-base 429; distinguish workspace cap. Actual transport pacing, retry-safe reads, bounded pagination, capacity and permissions must be verified. Full refresh of eight tables per effect is conservative for the tiny synthetic data set but could be costly; use only necessary reads after verifying equivalent integrity (no unsafe snapshot reuse). No additional business tables, requirements or Phase 2 changes.

### 8.3 Evidence

Authoritative checks 2026-11-29: https://airtable.com/developers/web/api/create-records confirms single POST, typecast default false, record fields/id and partial/redacted results; https://airtable.com/developers/web/api/field-model supports field value shapes; https://support.airtable.com/articles/6292134965-getting-started-with-airtable-s-web-api and https://support.airtable.com/articles/7735693959-Managing-API-call-limits-in-Airtable support pagination and rate constraints; https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/ supports HTTP methods, query/body, response status and pagination options. Direct exact list/update endpoints failed retrieval, so PATCH and exact list contract still require confirmation before approval. No live access.

Actual checks of saved pure JS adapter, synthetic transport fixtures and injected digest dependency:
| ID | Scope | Result |
|---|---|---|
| AT-ADAPTER-01 | Complete normalized snapshot drives saved planner | Pass |
| AT-ADAPTER-02 | Offset chain accepted; missing/repeated offset rejected | Pass |
| AT-ADAPTER-03 | Unexpected filtered request or failed/partial page rejected | Pass |
| AT-ADAPTER-04 | Duplicate provider or business key rejected | Pass |
| AT-ADAPTER-05 | Dangling and multiple linked IDs rejected | Pass |
| AT-ADAPTER-06 | Exact currency conversion, zero and invalid precision | Pass |
| AT-ADAPTER-07 | Create uses fixed URL, linked record array, ILS and typecast false | Pass |
| AT-ADAPTER-08 | Changed effect digest and unknown step/table rejected | Pass |
| AT-ADAPTER-09 | Create collision blocked | Pass |
| AT-ADAPTER-10 | Patch checks target and before-state | Pass |
| AT-ADAPTER-11 | Response and fresh correlated GET/list confirm | Pass |
| AT-ADAPTER-12 | Unknown, partial or stale response cannot confirm | Pass |
| AT-ADAPTER-13 | Wrong GET identity and absent list record blocked | Pass |
| AT-ADAPTER-14 | Low-stock reset writes null only for expected marker | Pass |
| AT-ADAPTER-15 | Missing required amount and malformed record ID rejected | Pass |
| AT-ADAPTER-16 | Missing table and malformed base config fail closed | Pass |

The first local attempt failed on select-option array validation in writeValue; corrected before final adapter upload, all sixteen checks passed. Readback of actual saved adapter and fixture replayed exact snapshot, request and confirmation.

Actual mock integration checks, exact saved planner and adapter using in-memory records, fixture UUIDs and digest lookup stub:
| ID | Scope | Result |
|---|---|---|
| AT-CHAIN-01 | All order-create effects map, apply in mock, and read back in order | Pass |
| AT-CHAIN-02 | All payment effects map and read back using captured order and linked IDs | Pass |
| AT-CHAIN-03 | Alternative cancellation only changes order status; no payment or stock movement | Pass |
| AT-CHAIN-04 | Low-stock adjustment creates one task and marker and resets when replenished | Pass |
| AT-CHAIN-05 | Mock uncertainty stops sequence without later writes or confirmation | Pass |
| AT-CHAIN-06 | Final snapshots remain valid inputs for the saved planner | Pass |

Mock order creation confirmed five effects; payment six; cancellation one; low-stock creation three; replenishment reset/closure three. Interrupt at first order item stopped after one confirmed header. This is a test harness, not actual CORE locking, provider response, n8n execution, integrated native digest, or production executor. Evidence source scope is limited to local pure and mock logic; 22 new functional checks and two separate verification records. Target gate remains NOT PASSED.

---

## 9. Order, payment and inventory orchestration

### 9.1 Implementation artifacts

The four full candidate exports are FIN-01, CORE-01, SAL-05 and FIN-02 (4/17). They are inactive and credential-free, not verified imports. Both parents are explicitly disabled (enabled=false and recoveryEvidenceVerified=false) in initialization. Replace environment base/table/workflow identifiers and bind the restricted runtime credential only after technical and owner approval of the actual platform, schema, transport, authority and recovery evidence. The flags are configuration safeguards, not proof of readiness or an authentication mechanism. Caller supplies exact operationId, kind, payload and fixed OWNER principalScope derived from authenticated gateway; no externally supplied configuration or scope. The parent normalizes input and computes canonical request fingerprint and fresh execution UUID, then acquires once through CORE. No nested lock. Payment does not call FIN-01 because captured financial values are authoritative.

Both exports embed the same generated state-machine, planner and adapter source in the Code nodes; these are generated copies of the controlled source versions, not separate implementations or independent evidence. Reconcile copies after any change. Repeated embedded library code adds export size but avoids dynamic file loading and speculative external dependencies; reduce generated duplication if equally maintainable and supported on target. Native crypto wrapper uses SHA-256 and UUIDv5 per prior contract; actual integrated runner execution pending.

### 9.2 Candidate node configuration

| Node / role | Candidate settings and behavior |
|---|---|
| Internal input | Execute Workflow Trigger 1.2, passthrough; trusted internal caller only |
| Initialize protected operation | Code 2, one item, exact kind/payload/owner checks and disabled config gate |
| Dispatch | Code 2, emit state plus exactly one route/call; preserve paired item |
| Route | Switch 3.2 expression mode, numberOutputs 5, output route 0 CORE, 1 FIN-01 (SAL-05 only), 2 GET, 3 POST/PATCH, 4 terminal |
| CORE input / Call CORE | Project only command fields; Execute Workflow 1.3 Database source, fixed environment ID, each, waitForSubWorkflow true, no mapped workflowInputs for passthrough child |
| FIN input / Call FIN-01 | SAL-05 only; project exact quote payload, same synchronous Execute Workflow configuration; FIN-02 route 1 unconnected |
| Pace read / Airtable read | Wait 1.1, timeInterval one second; HTTP Request 4.2 GET, validated URL, query JSON, credential placeholder (Header Auth), full JSON response including status, neverError true, no redirects, timeout 15s |
| Pace write / Airtable write | Wait 1.1 one second; HTTP Request 4.2 POST or PATCH from validated effect, JSON body, same restricted credential/full-response/timeout/no redirect settings |
| Apply response | Code 2, one response, retrieve corresponding Dispatch item via itemMatching(0), compare dispatch with reconstructed expected call, enforce command-specific success and return next state to Dispatch |
| Return controlled result | Code 2, project only controlled status, opaque resultRef, errorCode and internal postCommit references; no raw data, secrets or internal execution token |

Retry On Fail is false. Default stop-on-error behavior retains the lock when no controlled continuation is possible. HTTP error statuses are examined explicitly; neverError is not an authorization. One item is processed per iteration. Correlation relies on n8n's actual paired-item linking through cyclic dispatch, Wait and Execute Workflow nodes; the wrapper and real node behavior remain unverified. Empty/multiple or uncorrelated results must never authorize later writes; no production guarantee yet. Current source supports the proposed configurations, but exact n8n 2.49.8 serialized schema, selected Postgres version/driver and actual item-linking behavior remain unverified deployment checks. No direct API calls from Code. No live execution.

### 9.3 Orchestration and final consistency

Initial full unfiltered snapshot from eight transaction tables. Compile semantic effects before freeze; order create independently calls existing FIN-01 with its exact product schema and compares the captured quote and totals; no price/stock supplied by owner client. Freeze must return newly frozen; already_frozen is a recovery condition, not permission to continue. Before each effect, refresh target table and tables required for its linked references, compare the normalized relevant snapshot against the expected state, prepare exact request from frozen digest, record intent. Only recorded permits new write, not already_recorded. Execute a single provider effect, verify positive response, fresh GET and target table list; compare exact effect values/links, update expected in-memory projection with intended fields, confirm through CORE, then proceed. Final full eight-table read and normalized comparison, independently calculate physical/reserved/available stock, confirm all frozen steps before finish. The expected synthetic page wrappers are for internal expected-state comparison only, never actual provider evidence. A normalized projection comparison is not exhaustive proof of unchanged nonprojected fields or an independent validator of all provider semantics.

This targeted refresh reduces redundant reads from the previous full-table-per-effect design while retaining fresh target/link checks and final complete comparison under the cooperative global lock. It assumes all business writers honor the lock and there are no uncontrolled edits; verify equivalent integrity, reciprocal link behavior, actual API paging/permissions, rate and capacity. Local one-page fixture used 37 GETs for order create and 43 GETs for payment; at one-second pacing before every HTTP request and additional calls, synchronous response latency may exceed gateway/client timeout. Measure and reconcile before live enablement; use existing same-operation ID/outcome reconciliation, not blind retry or relaxed safeguards. Actual timeout limits, execution-data growth and memory/capacity require review; no new async business architecture approved. Page cap 100 per table per refresh, fail closed on exhaustion. This proposed cap/pacing is a technical choice, not verified throughput.

On definite pre-effect business rejection, finish rejected; for data integrity, quote mismatch, uncertain freeze/intent/write/readback or confirmation, hold where possible and stop later effects. Unknown acquisition or finish is outcome_unknown; no automatic retry, no forced release. Terminal replay returns stable reference without redispatch. Successful commit returns internal postCommit document/task references only. Document storage/delivery and manager notifications must be dispatched separately after confirmed commit via WF-FIN-03 and the approved alert routes; pending document/alert metadata retained, no duplicate sends. Those downstream dispatch and durable recovery paths are not fully wired in these candidates, so the complete business process remains incomplete.

Original-effect recovery: proposed saveExecutionProgress=true and saveDataErrorExecution/saveDataSuccessExecution=all to preserve restricted synthetic execution evidence. Do not enable without verified durability before provider write, access controls, retention/pruning, recovery identity, quiescence and security. Full execution state may contain sensitive business data and repeated snapshots; synthetic project only, minimize and restrict logs; real-world evidence persistence/privacy requirements unresolved. Do not treat saved progress or opaque record ID as proof of durable original intent. Actual integrated digest, recovery operator procedure and cross-session gateway handling remain unverified deployment checks; do not waive them.

### 9.4 Verification record

Current authoritative sources reviewed 2026-11-29:
- https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/ExecuteWorkflow/ExecuteWorkflow/ExecuteWorkflow.node.ts and https://github.com/n8n-io/n8n-docs/blob/main/docs/integrations/builtin/core-nodes/n8n-nodes-base.executeworkflow.md (synchronous internal child calls, passthrough mapping).
- https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/HttpRequest/V3/HttpRequestV3.node.ts and https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/HttpRequest/V3/Description.ts (request/body/query, full response, status, timeout, redirect options).
- https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Wait/Wait.node.ts (timeInterval, amount/unit).
These are current official sources, not selected-release validation. Exact target version, actual itemMatching correlation and execution-progress persistence still require verification.

Actual local JavaScript state-machine tests: exact embedded logic and saved planner/adapter, exact FIN-01 code; mock controller and HTTP; injected hash/UUID fixtures only. Two initial harness/integration errors were detected before upload: incorrect mock URL segment and extraneous available field in strict FIN-01 input; corrected. No n8n, database, actual provider or native crypto integration execution.

| ID | Scope | Result |
|---|---|---|
| PARENT-01 | Order calls actual FIN-01, freezes, confirms five effects and finishes | Pass |
| PARENT-02 | Payment confirms six effects and two pending documents | Pass |
| PARENT-03 | Cancellation changes only status | Pass |
| PARENT-04 | Low-stock creation and replenishment reset | Pass |
| PARENT-05 | Uncertain write retains recovery path and stops later effects | Pass |
| PARENT-06 | Already recorded intent blocks writes | Pass |
| PARENT-07 | Already frozen response blocks new execution | Pass |
| PARENT-08 | 429 read fails closed | Pass |
| PARENT-09 | Quote disagreement prevents freeze | Pass |
| PARENT-10 | Mismatched readback blocks confirmation | Pass |
| PARENT-11 | Uncertain finish reports unknown, no retry | Pass |
| PARENT-12 | Busy acquisition returns without reads or writes | Pass |
| PARENT-13 | Wrong full payment rejects before writes | Pass |
| PARENT-14 | Disabled configuration prevents execution | Pass |

Static/readback: 14/12 nodes with unique IDs and correct connections, inactive, no credentials or retries; same embedded engine; no unnecessary FIN-01 call in FIN-02. Saved exports' default configuration guards executed from exact readback, both blocked. Saved evidence traces show five/six confirmed effects for order/payment. Original shared SVG created, existence and size verified; rendering/preview unverified. These 14 functional/logical checks supplement 170 prior checks, with separate authoritative and static records. Technical approval NOT PASSED.

---

## 10. Financial document preparation and delivery

### 10.1 Implementation artifacts

Five of 17 workflow JSON candidates prepared. No PDF scope expansion. Renderer uses captured order item prices, amounts and historical VAT; reconciles totals and document number/type/link; requires linked confirmed full payment for tax invoice/receipt; payment request distinct. HTML escaped, Hebrew RTL, ILS and local date, no internal unit costs or recipient email. Stored HTML reflects order status at render time. Only synthetic records; legal/tax applicability not certified. Do not introduce actual business identity or tax registration details.

### 10.2 Candidate configuration and transaction boundaries

Internal trigger 1.2 passthrough; Code 2 initialization/dispatch/apply/projection; Switch 3.2 eight outputs, secondary Gmail method switch; Execute Workflow 1.3 synchronous CORE child with environment workflow ID; Wait 1.1 one second before Airtable GET/PATCH; HTTP Request 4.2 using fixed validated URLs, full response, JSON (Drive media text), no redirects, no retries, timeout 15 seconds. Separate restricted Airtable Header Auth, Drive and Gmail OAuth credentials (actual n8n credential type strings and scopes must be verified). Drive upload is raw multipart/related; Gmail send JSON raw MIME base64url. Exact selected-release schemas, item linking through loops, runner native crypto/Buffer, actual encoding and credential behavior remain unverified. No credentials or live enablement; configuration flags enabled=false and recoveryEvidenceVerified=false. These flags do not prove authority, security or recovery.

Trusted input: kind document.store or document.send, documentId, fixed OWNER principalScope, ownerConfirmed, approvedRecipient. Store accepts false/null; send requires explicit owner approval and validated recipient equal to linked current customer. Recipient selection never from model. Separate initial snapshot.read operation with empty frozen plan, full eight-table snapshot, verified finish and release; render outside lock; then acquire separate deterministic document operation and re-read authoritative metadata. Stable UUIDv5 names use the existing project namespace and canonical ["financial-document",kind,documentId]; request fingerprint binds approved recipient. Corrected-recipient/approval retry after terminal rejection must be explicitly designed; do not change fingerprint or reuse a conflicting operation ID.

Store: verify pending render, no existing URL, exact rendered content unchanged, private owner-only folder permission list (no nextPageToken, no public/group/domain permission, My Drive only). Request pre-generated Drive ID; freeze DRIVE_FILE and DOCUMENT_STORED. Record newly authorized intent; multipart create non-Workspace text/html with fixed generated ID, folder and content hash; on 200/201 or 409 obtain same-ID metadata, permissions and content and verify hash before confirming. Never interpret 409 as success by itself. Verify document metadata and before status; PATCH only Stored and restricted DocumentURL, read back and confirm; finish. No public sharing.

Send: re-read committed Stored record and approved recipient; only Reserved invoice may be sent as payment request; tax invoice/receipt require Paid and confirmed payment. Verify restricted Drive metadata, permission and file content. Build multipart MIME with deterministic Message-ID and attached exact HTML; no public link, no card details, educational notice. Freeze SEND_DOCUMENT and DOCUMENT_SENT, journal intent, send once, obtain Gmail Message and attachment readback; confirm recipient, sender, subject, message ID, SENT label, body and attachment hash before metadata Sent and final confirmation. Unknown provider response retains lock for authorized reconciliation; no blind send/retry and no duplicate financial number. Message-ID is correlation, not provider idempotency. Gmail acceptance is not proof of recipient receipt. Store and send are distinct operations, not part of order/payment commit.

### 10.3 Required corrections and open integration boundary

Before approval, independently bind send content to the original immutable stored-content digest/effect evidence, not only the mutable Drive appProperties/content pair; bind exact file and approved recipient/version to durable owner authorization, validate live sender/account and MIME header normalization. Current candidate's metadata verification checks selected fields; add full immutable document links/dates and unique stable-ID readback verification, ledger/payment consistency and final invariants. Verify storage/render status transitions, authorized reattempt after pre-effect rejection or changed recipient, known-no-effect versus unknown result, folder inheritance and genuine provider permissions, Gmail inline versus attachmentId retrieval, native UTF-8/base64url byte equality, original intent reconstruction and durable execution history. Post-commit parent dispatch remains pending, including owner gateway authorization and independent notification routing. Full snapshot refresh and synchronous calls introduce latency, retention and privacy risk; measure and minimize without removing essential controls. Do not enable candidate until blockers resolved. These limitations do not change approved business scope or defer essential safeguards to Phase 2.

### 10.4 Verification record

Authoritative sources checked 2026-11-29: https://developers.google.com/workspace/drive/api/guides/manage-uploads ; https://developers.google.com/workspace/drive/api/guides/create-file ; https://developers.google.com/workspace/drive/api/reference/rest/v3/permissions/list ; https://developers.google.com/workspace/drive/api/reference/rest/v3/permissions ; https://developers.google.com/workspace/gmail/api/guides/sending . Confirmed documented pre-generated non-Workspace IDs, 409 duplicate prevention, permission pagination, MIME multipart and base64url raw Gmail payload. Current contracts are not proof of selected n8n release, actual OAuth, credentials, MIME encoding, delivery or live behavior.

Actual local renderer checks (synthetic pages):
| ID | Scope | Result |
|---|---|---|
| DOC-01 | All three financial document types render Hebrew RTL and education warning | Pass |
| DOC-02 | Captured totals and VAT rendered exactly | Pass |
| DOC-03 | Tax invoice and receipt require confirmed linked payment | Pass |
| DOC-04 | No internal costs or email in document | Pass |
| DOC-05 | HTML injection safely escaped | Pass |
| DOC-06 | Inconsistent amounts rejected | Pass |
| DOC-07 | Cancelled unpaid invoice explicitly marked no payment due | Pass |
| DOC-08 | Malformed recipient rejected; duplicate series was not separately exercised in this assertion (original evidence label overstated scope) | Pass |
| DOC-09 | Renderer deterministic for fixed approved snapshot | Pass |

Actual mock delivery checks (saved renderer/adapter and state-machine code, injected hash, encoding and UUID fixtures):
| ID | Scope | Result |
|---|---|---|
| DELIVERY-01 | Store acquires separate snapshot and store operations, confirms Drive and metadata | Pass |
| DELIVERY-02 | Owner-approved send confirms Gmail and metadata without public sharing | Pass |
| DELIVERY-03 | Public folder permissions prevent file create | Pass |
| DELIVERY-04 | Content mismatch prevents Stored status | Pass |
| DELIVERY-05 | Drive 409 requires same-ID verification before confirmation | Pass |
| DELIVERY-06 | Unknown Gmail send retains recovery without updating Sent | Pass |
| DELIVERY-07 | Changed recipient blocks send | Pass |
| DELIVERY-08 | Repeated intent does not authorize provider call | Pass |
| DELIVERY-09 | Gmail readback recipient mismatch blocks confirmation | Pass |
| DELIVERY-10 | Disabled config blocks before any call | Pass |

---

## 11. Lead registration, consent and interest

| Node stage | Candidate type/version | Behavior |
|---|---|---|
| Internal input | executeWorkflowTrigger 1.2 | Trusted owner-only caller; passthrough |
| Initialize / Dispatch | code 2 | Exact request, safe email normalization, default-off guard; fixed CORE/read/write/result commands |
| Route | switch 3.2 | Expression outputs 0 CORE, 1 read, 2 write, 3 result |
| CORE input / Call CORE | code 2 / executeWorkflow 1.3 | Exact command, placeholder ID, wait for completion |
| Pace read/write | wait 1.1 | One-second pacing |
| Airtable read / write | httpRequest 4.2 | Fixed table URLs, GET or POST/PATCH, JSON, Header Auth placeholder, full response, no retry, no redirect |
| Apply response / Return result | code 2 | Lock-owned complete lead pages; exact effect, freeze/intent, provider write and GET, final complete read, confirm/finish; correlated sanitized result |

Reject duplicate or ambiguous lead before creation; stable LEAD-UUID reference; explicit consent evidence and nonfuture date; date-only evidence normalized to Israel-local midnight marker, not asserted actual event time. Revocation clears due date and eligibility, preserves prior evidence/link/history; no resubscribe after opt-out. No provider write on uncertain freeze or intent; unknown write/readback retains lock for authorized reconciliation. Existing foreign links preserved and shape checked; authoritative linked-record existence validation remains incomplete outside the new registration interest path. Original full plan reconstruction, SQL/driver, actual consent evidence, native crypto, provider field clearing/zero semantics, actual node schemas, item pairing, legal and retention controls remain unverified deployment checks.

---

## 12. Sales outreach and follow-up

### 12.1 Artifact, configuration and recovery boundary

Accepted manual Phase 1 recovery is prepared in WF-SAL-02_v0.3.json. One owner-only original is retained and verified before business intent. The two frozen business steps are SEND_INITIAL/SEND_FOLLOWUP and LEAD_STATE; private storage preparation is not a business step. Prior STORE_ORIGINAL plans and their archived evidence remain v1 and must never be converted during partial recovery. Current consent/mailbox checks remain mandatory and unknown sends stay held.

| Node group | Current configuration |
|---|---|
| Sales schedule, initialization, CORE, paced Airtable and Gmail | Existing identities/types/versions retained; inactive and default-off; no automatic effect retry |
| Route switch3.2 | Eight outputs: 0 CORE,1 read,2 write,3 Gmail read,4 Gmail send,5 model,6 summary,7 private recovery |
| Private recovery record | One HTTP Request4.2 replaces three obsolete Drive nodes; fixed trusted Drive call, owner-only checks, pre-generated ID, exact original create/readback, explicit text body; see §27 |
| Draft chain/model/parser | Existing minimized projection, prompt/schema/model options unchanged; no recovery original or authority in model data |

Exact current source is the named JSON and its matching n8n canvas/panels; there are 19 nodes. No new workflow/integration/model or service.

### 12.2 Deterministic stages and effect integrity

Scheduler takes a protected snapshot (snapshot.read, freeze empty plan, complete Products and Leads pages, verify three products and unique business and provider IDs, map linked interests, release before model). Process eligible candidates sequentially; due follow-ups first, then ordered lead creation/identity. Leads without matching active interests, valid consent or unique synthetic identity do not reach send. Model may return draft or review with exact language and approved refs only; no recipient, status, financial or tool authority. Malformed/model-injected output reviews without mutation. Initial language comes from trusted workflow configuration (default en, he supported), follow-up must retain exact prior subject and language label; no new DB field.

Use stable UUIDv5 from leadId and initial/follow-up mode. Acquire the sales operation and re-read complete current Products and Leads; compare exact draft snapshot and eligibility. Check private folder, generate ID, scan complete dedicated mailbox (max five pages/500 messages; conservative proposed cap, no truncation; exact profile count/history and every metadata item checked). Prepare deterministic original content with verified prior thread, approved template and subject. Freeze the two v2-bound SEND_INITIAL/FOLLOWUP and LEAD_STATE entries, then create and verify the single retained original before any business intent. Verify its exact byte root and both bound semantic digests. Re-read unchanged lead, repeat complete mailbox scan and re-prepare exact original, compare, record send intent, recheck profile and 30-second freshness immediately before send. No Gmail request if any check fails. Send once, read provider raw MIME, verify original recipient, sender, body, headers, thread, stable ID, SENT label and plausible timestamp. Confirm send before lead intent, patch only verified status/count/LastContact/NextFollowUp/thread, exact readback of full normalized row, confirm and finish. On unknown write, intent or mismatch after freeze retain lock/hold; completed stable replay performs no provider effects. Before freeze, definite validation rejection can release without writes. An unknown send is never retried automatically. All actual target steps remain unexecuted.

### 12.3 Verification record and limitations

Current official sources: n8n Schedule Trigger, Execute Sub-workflow, HTTP Request, Basic LLM Chain, OpenAI Chat Model and Structured Output Parser documentation; Google Drive API create-file, manage-uploads and permissions/list; Gmail users.messages/get/list/send and users.getProfile; OpenAI model gpt-6-luna documentation. Exact URLs in verification v0.2; source gate V-57 partial (selected tagged schema and actual account/runner behavior unverified). That earlier three-step candidate is historical. Current RC-01 preparation is accepted and verified locally; no new architectural service was added. 

---

## 13. Email reply processing

Current native file WF-SAL-03_v0.5.json has 19 nodes. It retains the existing bounded schedule/mailbox scan, sent-thread/lead correlation, strict plaintext/language handling, model classification and sticky consent guards. A new HTTP Request4.2 node, Airtable review task create, uses existing paced write routing. Exact current node configuration and defaults are in the JSON/HTML pack.

Direct mutation requires either explicitly synthetic fixture mode with an approved exact message digest, or trusted_receiver mode with independently verified ingress trust, fixed Authentication-Results authserv-id, aligned DKIM and DMARC pass, and exact original-thread/lead correlation. A header match by itself is never trusted. Fixture mode is test-only. Missing/unsupported/failed evidence, quoted/ambiguous text, malformed classifier output or an unsupported sender state goes to durable review rather than mutation. Model output cannot authenticate a sender or renew consent.

One stable review identity creates a Tasks row only after its exact bounded Gmail original is privately retained and the immutable plan/intention are acknowledged. Unknown POST/readback stops without retry/second task; terminal proof binds the original task. Owner review uses existing task screens and requires manual investigation; completing a task neither changes a lead nor authorizes consent/replay. §29.1 gives the exact record and limits. GAP-R01..15 are actual local wrapper checks, with official Gmail/RFC/Airtable sources in GAP-A01/02. Existing historical reply evidence remains preserved with its original version; no actual sender authentication or native/provider execution is claimed.

---

## 14. Owner-confirmed conversion

### 14.1 Current artifacts

### 14.2 Conversion workflow configuration and boundaries

The existing owner request is exactly operationId (UUIDv4), kind lead.convert, payload {leadId, ownerConfirmed:true}, trusted principalScope OWNER. The existing gateway validates and adds trusted scope. The internal child rejects invalid confirmation, identity, injected fields and caller scope. Its three default-false configuration guards are enabled, recoveryEvidenceVerified and nativeSchemaVerified; table/base and CORE workflow identifiers are placeholders; no credentials embedded.

| Node(s) | Candidate type/version | Configuration |
|---|---|---|
| Internal input | executeWorkflowTrigger 1.2 | passthrough, trusted caller only |
| Initialize lead operation, Dispatch, Apply response, Return result, CORE input | Code 2 | one-item contract, canonical SHA-256 fingerprint, exact staged effect and response association |
| Route | Switch 3.2 | expression 0 CORE, 1 read, 2 write, 3 result |
| Call CORE | executeWorkflow 1.3 | fixed database ID placeholder, wait true |
| Pace read/write | Wait 1.1 | one second |
| Airtable read | HTTP Request 4.2 | GET fixed table/record URL, Header Auth placeholder, JSON query, full response, 15s timeout, no redirect |
| Airtable write | HTTP Request 4.2 | POST new customer or PATCH existing lead, JSON fields, typecast false, full response, no retry/redirect |

Acquire the global lock once, read all paginated Leads and Customers, reject malformed/duplicate IDs and ambiguous normalized email matches. Current lead must be Interested and have no existing customer link. Existing matching customer must have exact NFC-normalized case-sensitive name as well as matching normalized email; a mismatch requires owner review rather than an automatic overwrite or inferred identity. This is a conservative candidate design choice, not a new business policy. If none exists, create stable CUST-<operation UUID> from the lead's name/email, leaving optional Phone/Address absent; provider-created timestamp must agree on readback. Freeze CUSTOMER (if new) and LEAD_CONVERTED in that order. Link verified actual customer record ID, set status Converted and clear NextFollowUp. Preserve marketing consent, historical message/interest and all other lead fields; no order, payment, email or model action. Record intent before each write, verify returned record and separate readback, compare complete final lead/customer snapshots, confirm and finish. Uncertain write, prior intent, freeze or final mismatch retains lock; no automatic mutation retry.

Completed original-operation replay in v0.2 does not repeat writes: acquire a separate fresh read-only snapshot operation, freeze empty plan, check current lead is Converted or later Unsubscribed with one linked existing customer and unique relevant identities, finish the snapshot before returning original correlated lead reference. This verifies current link existence, not historical immutable original customer identity; full historical-plan reconstruction and recovery are blocking, including partial customer creation/link recovery. No SQL schema or business table changes.

### 14.3 Gateway configuration and verification

WF-APP-01 v0.8 adds output 5 to the existing expression Switch 3.2, Prepare conversion call Code 2 (requires OWNER, lead.convert, ownerConfirmed true), Call SAL-04 Execute Sub-workflow 1.3 fixed database ID placeholder and wait true. Existing normalize result requires exact child operationId and lead reference, null postCommit and no error for success, otherwise controlled status or outcome_unknown. Prior ten configured actions retain their branch selection; 11/20 bindings now configured, nine unavailable. Original application request and response contracts unchanged; Streamlit source v0.2 unchanged.

SAL4-01..11 and SAL4-12 (static) were executed on v0.1 in local V8 using synthetic provider/controller responses and injected hash/UUID. SAL4-R01..04 and GW-CONV-01..05 plus GW-CONV-06 (static) were executed on v0.2 and gateway v0.5, covering separate replay lock and linked-customer validation, later unsubscribe, no false success on busy/uncertain state, owner-confirmation and exact response correlation, existing route regression and default-off compile. 20 distinct functional/logical and two static checks passed. Historical 11 tests were not individually repeated on corrected version; targeted replay tests establish changed-path behavior only. Current official n8n Execute Sub-workflow and HTTP Request docs and Airtable Web API pagination and field models reviewed (V-59 partial): exact selected node release, native crypto runner, SQL, actual authorization, provider linked-field semantics, latency and retention remain unverified. No external execution.

---

## 15. Approved policy preparation

### 15.1 Scope and source boundary

WF-CS-02_v0.2.json is an inactive, ten-node maintenance candidate for CS-05 and BR-04. Approved_Policy_Manifest_v1.0.json contains exactly POL-01..POL-05 in English and Hebrew, one document per policy/language pair. It is generated from Customer_Policy_v1.0.md, not a second policy authority. The approved policy and generated manifest remain unchanged;historical policy verification retains their source digests. No policy promise, agent authority, database field, business table, product requirement or Phase 2 decision changes. All legal and educational limitations of the approved source remain.

The selected source baseline is the official n8n@2.49.8 tag, released 27 November 2026. This establishes a reproducible design/source baseline, not the version installed in an actual Cloud environment. The candidate has not been imported or executed in n8n. OpenAI embeddings, actual semantic ranking, workflow permissions, instance execution context and resource availability have not been exercised.

---

### 15.2 Graph and exact configuration

| Node | Type/version and configured behavior |
|---|---|
| Owner manual maintenance | n8n-nodes-base.manualTrigger v1. No webhook, schedule or Execute Workflow Trigger. |
| Prepare approved manifest | n8n-nodes-base.code v2, runOnceForAllItems. ENABLE_REBUILD=false, MAINTENANCE_CONFIRMED=false, EDITOR_ACCESS_RESTRICTED=false. Ignores caller input. Throws while any guard remains false. Emits ten hardcoded source-derived documents only after an authorized operator deliberately configures all prerequisites. |
| Insert approved policy | @n8n/n8n-nodes-langchain.vectorStoreInMemory v1.3. mode=insert; memoryKey={"__rl":true,"mode":"id","value":"ai_erp_public_policy_v1_0"}; clearStore=true; embeddingBatchSize=10. |
| Verify insertion acknowledgement | Code v2. Exact ten-item content/metadata/identity comparison against the prepared manifest; then emits one inventory query. Insertion output is an acknowledgement, not proof of vector persistence or retrieval. |
| Audit complete store | Same vector node/key, mode=load, prompt={{ $json.prompt }}, topK=11, includeDocumentMetadata=true, useReranker=false, alwaysOutputData=true. Requesting one beyond the expected ten exposes extra/duplicate inventory when returned. |
| Build retrieval fixtures | Code v2. Requires exactly ten unique source-exact inventory documents. Emits ten exact-text queries and expected identity/language pairs. |
| Retrieve ten fixtures | Same vector node/key/embedding, mode=load, prompt={{ $json.prompt }}, topK=3, includeDocumentMetadata=true, useReranker=false, alwaysOutputData=true. |
| Verify retrieval observations | Code v2. Groups results by pairedItem.item, requires every fixture, validates all returned texts/metadata and duplicate identities, then requires the exact expected language/policy document. Returns an observation with readyForCustomerUse=false. |
| Load exact approved text | @n8n/n8n-nodes-langchain.documentDefaultDataLoader v1.1. dataType=json; jsonMode=expressionData; jsonData={{ $json.pageContent }}; textSplittingMode=simple. options.metadata.metadataValues contains policyId, version, language, section, source, each mapped from the same input item's metadata. |
| Public policy embeddings | @n8n/n8n-nodes-langchain.embeddingsOpenAi v1.2. model=text-embedding-3-small; options.dimensions=1536, batchSize=10, stripNewLines=false, timeout=30. Credential type openAiApi is intentionally unbound; configure approved CRD-INT-05-01 only in an authorized target environment. |

The loader connects by ai_document to insertion. One embeddings sub-node connects by ai_embedding to insertion and both retrieval nodes. Main connections follow the eight main nodes in table order. No custom splitter is needed: all approved paragraphs are single-line, trimmed and under 1000 characters; the loader's supported simple splitter uses size 1000/overlap 200. Source inspection establishes this configuration; actual n8n expression evaluation and loader output remain runtime checks. The validators accept only expected metadata, plus constrained TextLoader loc.lines={from:1,to:1} and optional blobType=text/plain. Unknown metadata, altered text, split passages or wrong provenance stop execution.

---

### 15.3 Clear-store and maintenance safety

Tagged handleInsertOperation collects documents then calls populateVectorStore once per embeddingBatchSize. The in-memory node passes clearStore into MemoryVectorStoreManager.addDocuments, which deletes that key before adding. Therefore clearStore=true with several batches can erase earlier documents. The candidate validates exactly ten documents and fixes embeddingBatchSize=10 so there is one insertion call. Both are invariant configuration: changing source count, splitting, batch size or node version requires regeneration and affected verification. Do not enable this graph with an arbitrary source or a reduced batch size.

Before an authorized rebuild, restrict workflow editing/execution to the owner and suspend policy answers for the maintenance window. These are deployment prerequisites; the three Code constants are deliberate default-off safety guards, not an authentication service. Do not trust self-reported user roles or request flags. No live access or enablement is authorized by preparation of this candidate.

Failure, cancellation, credential error, incomplete load, malformed or absent retrieval leaves policy answering unavailable. Automatic retries and continue-on-error are not configured. Exact acknowledgement and inventory checks must complete, followed by ten fixture retrieval observations. The final result never writes a durable ready flag or enables another workflow. Restart, memory cleanup, later mutation or concurrent editor activity may invalidate any prior observation. Same-key rebuilding and customer requests must not overlap. A global key is not tenant isolation or a security boundary; only approved public synthetic text belongs here.

---

### 15.4 Customer retrieval contract and remaining integration

Normal customer retrieval uses Get Many (mode=load), topK=3, current bounded question and the same key/model/dimensions. Validate every returned document against the exact current manifest. Known valid opposite-language passages may be discarded after validation; they can never supply an answer in the other language. Duplicate, stale, foreign, altered, malformed or empty results fail closed. A source-exact passage is not proof it answers the question.

Policy_Validation_v0.1.js provides the pure validation/selection functions used by the candidate and available to the later consumer. selectPolicyEvidence requires trusted, unique expected policy IDs (at most three) and complete language-specific evidence. These IDs must come from an independently validated relevance decision inside WF-CS-01, never from customer input or an unchecked model claim. Without that decision, return unavailable/clarify; do not guess a policy or invent a similarity threshold. The helper does not implement semantic relevance or caller identity. Questions with more topics than bounded retrieval can cover must be clarified or safely declined, not partially answered as complete.

The current WF-CS-01 implements per-request policy validation and deterministic rendering as specified in §18. Actual semantic retrieval quality and customer readiness remain unverified. Actual exact-text fixture ranking, broader bilingual semantic relevance, authorized caller isolation, empty-output/item pairing, Simple Vector Store restart/eviction and concurrent maintenance behavior need target-runtime validation after a separate scope authorization. Product lookup can remain separately available according to its own verified contract. No new durable vector database is introduced.

---

### 15.5 Triple verification, evidence and proportionality

| Level | Observed preparation evidence and limits |
|---|---|
| Authoritative | V-60: official n8n@2.49.8 release and tagged node/factory/loader/insertion/load/memory-manager/embedding/manual/Code/helper sources reviewed. Exact supported versions, serialized fields, metadata collection shape, output document/score/pairedItem, one-batch behavior and memory limitations established within source-review scope. OpenAI model documentation confirms text-embedding-3-small availability. No installed target or provider behavior certified. Source URLs, date, hashes and facts are recorded in WF-CS-02_Verification_v0.1.json. |
| Static | CS2-S01: ten UUIDs/names, graph endpoints and typed sub-node edges, inactive flag, absent credentials/retries/public triggers, all four Code bodies compiled, fixed key, batch size, topK and model consistency checked. Original-byte source passages cross-checked with generated manifest. SVG rendered and visually reviewed. |
| Functional/logical | CS2-01..33: 33 observed local passes. Exact generated guards/acknowledgement/audit/fixture Code and pure helper functions executed with synthetic retrieval fixtures. Tagged upstream insertion handler executed after type-only stripping with mocked loader/context/embedding/store/analytics, proving one ten-document batch and reproducing the four-clear/last-one-document hazard at size three. Cancellation/partial batch rejected by acknowledgement. Tests also cover all ten identities, absent/duplicate/foreign/stale/altered/malformed text and metadata, wrong language, unexpected splitting, empty store, extra inventory, missing/incorrect fixture correlation, insufficient topic evidence and invalid queries. No actual LangChain splitter, n8n expression runner, embedding model, retrieval engine or provider was executed. |

Code necessity: native vector insertion, data loader, simple splitter and embedding nodes perform supported platform work. Custom Code is restricted to approved-source generation, deliberate default-off guards, exact provenance/batch validation and fixture observation; those requirements cannot be replaced by an unchecked similarity search. The standalone pure helper is the testable source for validation functions embedded in isolated Code nodes; repeated embedded validation is needed because imported Cloud Code nodes cannot require a project-local helper file. No additional business state, dependency installation, classifier, reranker, vector service or speculative recovery framework is added. All existing transaction/security controls remain unchanged.

Technical status: prepared and statically validated within the recorded scope, with observed offline checks. No technical approval, successful import, live rebuild, semantic-RAG evaluation or customer-readiness claim. That component baseline did not establish runtime readiness; the current overall register remains RELEASE REVIEW PENDING. Formal TC-CS-01/E2E-04 remain Not run; CS-05/CS-08/NFR-03/NFR-04 and RSK-05/RSK-09 mappings identify preparation evidence, not completed end-to-end coverage.

---

WF-CS-03 public catalogue lookup, WF-CS-04 escalation and WF-CS-01 conversation are now supplied in the current inventory. They reuse this approved manifest and bounded validation contract. Keep WF-CS-02 disabled until target prerequisites, maintenance and required runtime checks are explicitly authorized and verified. Existing recovery, SQL, sender-authentication, gateway, legal/academic, visual and final release blockers remain unchanged.

---

### 15.7 Reproducing the offline checks

The recorded WF-CS-02 replay used its original standalone runner and hash-verified upstream source fixtures. Those research inputs and that historical runner are not part of this submission package; the recorded results remain in WF-CS-02_Verification_v0.1.json. The self-contained current reproduction commands and their exact limited scope are in Implementation_Guide.md §7. Reproducing that selected suite does not independently rerun all historical checks.

---

## 16. Public catalogue lookup

---

### 16.1 Exact graph and configuration

| Node | Type/version | Configuration and purpose |
|---|---|---|
| Internal input | executeWorkflowTrigger 1.2 | inputSource=passthrough; own strict validator, no public trigger |
| Initialize public catalogue | Code 2 | Exactly {productIds: []}; zero–three distinct PRD-001..003, empty selects all active; reject extra fields. Internal enabled/callerRestrictionVerified/recoveryEvidenceVerified all false. Fixed CUSTOMER scope; native crypto.randomUUID and SHA-256 |
| Dispatch | Code 2 | Exact controller command or trusted URL; state stays internal |
| Route | Switch 3.2 | Expression mode, three outputs, output={{ $json.route }} |
| CORE input | Code 2 | One-item command projection only |
| Call CORE | executeWorkflow 1.3 | Database workflow resource locator REPLACE_WITH_WF_CORE_01_ID; per item; waitForSubWorkflow=true |
| Pace read | Wait 1.1 | timeInterval, amount=1, unit=seconds; sequential requests |
| Airtable read | HTTP Request 4.2 | GET; genericCredentialType=httpHeaderAuth unbound; fixed API origin and trusted base/table IDs; query encoded in URL, sendQuery=false; timeout=15000 ms, redirects disabled, JSON full response, neverError=true; no automatic retry |
| Apply response | Code 2 | Dispatch.itemMatching(0) association, exact command/request comparison, state transition and pure validation |
| Return result | Code 2 | Terminal {status,data} only; status ok, unavailable or rejected |

Workflow active=false, executionOrder=v1, callerPolicy=none, no credentials/pinData/public webhook. After separately authorized deployment, bind actual controller/base/four table IDs and restricted credential, restrict callers to actual WF-CS-01 workflow ID using workflowsFromAList/callerIds and limit editor access. Verify identity, recovery and item association before deliberately changing the three guards. Caller input cannot enable them. Guards alone are not deployment authentication. No platform-generated IDs or credentials are fabricated.

---

### 16.2 Minimal full snapshot and public output

Acquire fresh snapshot.read with fixed CUSTOMER scope, separate fresh operation/token UUIDs and fingerprint of canonical validated query. Require acquired response with effectiveAt; freeze_plan plan=[]; read all pages of all four tables. No cached stock, filtered subset, view or maxRecords. pageSize=100, at most 100 pages/table; encode provider offset, reject cycles, duplicates, truncation or mismatched request chains. Delay one second before each GET is conservative for this serialized path, not proof of account-wide rate limits. A 429 returns unavailable after rejection/release; no blind retry.

| Table | Explicit requested fields |
|---|---|
| Products | ProductID, Name, Category, Model, Description, SellingPrice, Status |
| Orders | OrderID, Status |
| OrderItems | OrderItemID, OrderID, ProductID, Quantity |
| InventoryMovements | MovementID, ProductID, OrderItemID, MovementType, QuantityChange, Date, Reason |

No customer records or costs are fetched. Linked raw IDs are internal only. Validate exact three catalogue IDs, active/inactive status, required public text, two-decimal nonnegative net prices, raw/business uniqueness, record dates, single valid links, positive integer item quantities and stable business identities. Preparing/Recovery required orders invalidate the snapshot. Every order needs items; each Paid line needs exactly one matching negative sale, Reserved/Cancelled lines cannot have sales. Initial movements are exactly +100/product; replenishment positive; adjustment requires reason. Unknown/malformed fields fail closed, including unexpectedly returned UnitCost. Empty optional Airtable fields may be omitted; required public fields cannot.

Physical stock = signed movement sum. Reserved = quantities linked to Reserved orders. Available = physical − reserved, nonnegative, all sums checked with BigInt and safe integer bounds. Integer net agorot plus half-up VAT at approved 1800 basis points yields grossPriceAg. No selling-price/cost snapshot, finance calculation or business-write validation is removed from its original transaction workflow. This read adapter verifies the stock facts needed for its output and relies on all business writers honoring the existing global controller.

Only after exact successful CORE finish return {status:"ok",data:{asOf,currency:"ILS",products:[{productId,name,category,model,description,grossPriceAg,available,evidenceId}]}}. Evidence IDs are CATALOGUE:<public product ID>:<SHA-256 of canonical timestamp and facts>. They identify the returned snapshot; they are not authentication tokens or durable external records. No internal operation/token, raw record IDs, customer details, unit costs, thresholds, pages or source config leave the terminal result. Active selected products only; [] selects all active. Facts are current at asOf, not stock reservations. Translation/model answer/recommendation remain WF-CS-01 responsibilities; no fabricated translated specifications.

Read/data failure after owned freeze uses rejected finish then returns unavailable with data=null regardless of rejection acknowledgment. Ambiguous freeze uses hold; unknown finish never returns facts. Broken item association stops without speculative unlock. Unexpected node abort/timeout may leave the controller locked and requires verified manual recovery; do not infer release or retry an uncertain controller call. All actual role, SQL/driver, concurrency and recovery checks remain pending.

---

### 16.3 Three verification checks, traceability and proportionality

V-61 reviewed official n8n@2.49.8 source for HTTP Request wrapper/V3, Execute Workflow/Trigger, Switch V3, Wait and workflow interfaces. Exact URLs and SHA-256 hashes are in verification JSON. HTTP 4.2, Execute 1.3, Trigger 1.2, Switch 3.2, Wait 1.1 and Code 2 match the selected source baseline; installed instance is unknown. Official Airtable documentation confirms pages up to 100, offset continuation, repeated fields[] projection, omitted empty fields, five requests/second/base and URL limit 16000 characters. Sources: https://support.airtable.com/articles/6292134965-getting-started-with-airtables-web-api ; https://support.airtable.com/articles/9428033215-url-length-limitations-for-web-api-requests ; https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.executeworkflowtrigger/ . Research date 2026-12-03. Source verification is limited to these facts, not import acceptance or installed behavior.

CS3-S01 statically checks graph connections, IDs, compilable Code, no credentials/automatic retry/public trigger, HTTP options and default callerPolicy=none. CS3-01..39 are 39 observed local functional/logical passes in Node.js v24.22.3 with synthetic linked records and mocked controller/API responses. Covers default guards, exact public facts, product filters, empty transactions, privacy, query validation, busy/replayed locks, uncertain freeze/finish, read failure, pagination/cycles, incomplete catalogue, duplicate identities, forbidden/missing fields, future records, invalid prices/quantities/links/orders/movements/sale states, overreservation, rounding/overflow, fresh UUIDs, response association, replenishment/cancellation and generated initializer crypto. Replayed identically without additional coverage counts. Runner writes a separate replay when baseline exists; preserve baseline and its hashes. Run node WF-CS-03_Offline_Verification_v0.1.js beside helper/candidate. Code is embedded because isolated Code nodes cannot import this local helper. Reuse prior controller/snapshot/pricing patterns; omit unrelated finance/analytics modules. HTTP supports exact field projection/full response for strict pagination validation; no additional service or dependency. Ten native nodes plus necessary deterministic validation are proportionate to the existing contract.

| Requirement / case | Evidence and remaining gap |
|---|---|
| CS-02/03/04/06; BR-04; TC-CS-01; E2E-04 | CS3-02..07,13..35,38; deterministic public fields, gross price and stock; actual consumer/model not run |
| CS-01/08 | Partial supporting adapter only; no Telegram or bilingual model/translation evaluation |
| NFR-03/04; RSK-05/09 | CS3-01,05..12,19,36..39 and CS3-S01; fixed scope, fail-closed projection; actual native caller ACL, credential isolation and itemMatching untested |

---

## 17. Customer escalation

---

### 17.1 Trusted input, identity and privacy

The exact input is {eventId,conversationId,eventAt,issueCode,productIds,verifiedUrgent}. eventId/conversationId are distinct opaque UUIDs; eventAt canonical UTC ISO timestamp; issueCode is policy_review/order_enquiry/public_information/other; productIds zero–three distinct PRD-001..003; verifiedUrgent boolean. No scope, workflow ID, URL, destination, raw customer ID, free-text title, transcript, contact, health/payment/card data or credentials accepted. WF-CS-01 must derive stable event UUID from verified bot/account/update identity and stable conversation UUID from verified bot/private chat, without token namespace, after private-chat/event checks. Never let a model choose event/conversation identity or urgency. The parent must establish a verified urgent business issue deterministically; otherwise verifiedUrgent=false. Actual trusted event identity and durable original-request retention are unresolved integration checks; eventIdentityVerified/recoveryEvidenceVerified remain false.

Native crypto UUIDv5 with project namespace 4f5c9205-2d7b-4cef-96b7-a8665982a030 generates separate task and alert operation IDs from eventId and purpose. TASK-<task operation UUID>; SourceReference CUSTOMER_ESCALATION:<event UUID>. Fresh UUIDv4 execution tokens per operation, fixed CUSTOMER scope, SHA-256 canonical fingerprints. Same event/purpose must keep immutable normalized input; conflicting payload is refused by the existing journal. Namespace and UUIDs are identifiers, not secrets/authentication. All business writers must honor the existing global lock.

Task fields are deterministic: Title 'Customer escalation: <fixed issue label>'; Description holds only opaque conversation/event UUID, issue enum and selected public product IDs; Priority Medium or High only from the trusted verifiedUrgent boolean; Status Open; SourceReference stable. Created is native read-only and omitted from POST. DueDate and low-stock-only AlertStatus are not set. Opaque conversation identifiers are pseudonymous internal coordination context, not proof of anonymization; no model receives the Tasks snapshot. Full contextual follow-up requires separately validated private-chat correlation in WF-CS-01; this adapter does not expose a customer's identity or promise contact details.

Technical abuse-control defaults proposed for target verification: three committed escalation tasks per opaque conversation in a rolling 600 seconds, including completed/cancelled tasks; new event age up to 86400 seconds. Operator may configure limits within validated bounds (1–10/window; window 60–86400 seconds; event age 60–86400 seconds). Existing complete Tasks records provide durable counts; no volatile memory/new table. Under the same global lock, check current history before creation; malformed escalation history/future records/duplicate sources block. Different conversations have separate limits. Completed event replay does not consume a new slot. rateLimitVerified=false requires numerical policy/settings validation before enabling; this working choice is not an approved new business policy or proof of abuse resistance. No accepted essential control is deferred to Phase 2.

---

### 17.2 Task, replay and separate notification protocol

1. Acquire task.escalate with stable task operation and fresh token. Read complete Tasks pages (pageSize=100, max 100 pages, encoded offsets/cycle and duplicate detection). Request TaskID/Title/Description/Priority/Status/SourceReference/Created/DueDate/AlertStatus; do not query other business tables. Global lock plus source uniqueness prevents duplicate creation by compliant writers. Unexpected existing source without completed journal is refused, not adopted or overwritten.
2. Freeze exactly [{step:'TASK',ref:taskId,digest:SHA-256(canonical task fields)}]. Obtain newly recorded intent before POST. already_recorded is not permission to repeat an effect. One single-record POST fields, typecast=false, returnFieldsByFieldId=false. No Created/DueDate/AlertStatus write.
3. Require full non-redacted creation response, independent GET by candidate provider ID, then a fresh complete Tasks list. Exact immutable fields, Created/createdTime, raw ID, stable task ID/source and unique table membership must all agree. Airtable GET can fall back across the base when a requested table misses, so GET alone cannot prove Tasks membership. No confirmation for timeout/429/partial/redacted/unknown responses.
4. Confirm TASK with opaque AT:<record ID>:<SHA-256 of verified record> evidence, then successful finish with task reference. Unknown effect/confirm/finish retains ownership for manual reconciliation. A pre-effect validation/rate rejection uses rejected finish; an unverified rejection returns unavailable, not a claimed release.
5. Completed task replay acquires a separate fresh snapshot.read, freezes empty plan, checks exact unique current task (valid later closed status permitted), releases it, then handles alert. Missing or altered committed task never yields task success or a notification. No repeated task POST.
6. Begin a separate alert.send with stable event-purpose alert UUID, fresh token, owner destination/bot and message digest in fingerprint. Freeze exactly SEND_ALERT, obtain fresh intent, use native owner Telegram credential and fixed private destination. Message contains only task ID, fixed issue label and priority. No raw conversation, opaque conversation identifier or customer contact in alert.
7. Require Bot API ok/result envelope with positive integer message_id, exact text, configured private chat ID/type, verified sending bot ID/is_bot and fresh provider date. Reject altered text/entities/reply markup. Confirm SEND_ALERT with an opaque provider reference/hash, then successful finish. Completed alert journal replay returns confirmed without send; wrong completed reference is refused. No Bot API idempotency guarantee or unproven get-message method is assumed. Unknown send/confirmation/finish stays pending and requires recovery, never blind resend.

Return only {status,taskId,taskCreated,notification}. status ok means confirmed task and alert; partial means verified committed task with pending notification; rate_limited means pre-effect rejection acknowledged; unavailable/rejected never imply task creation. taskId is null until confirmed task commit/current replay. notification is none/pending/confirmed. Parent must say a task exists only when taskCreated=true, and must not say manager notified when pending. A node abort or broken item association may leave the lock held; no speculative unlock, invented provider success or silent partial success. The adapter requires the existing Phase 1 verified manual recovery/original evidence procedure before enabling; that procedure and provider quiescence remain unverified deployment checks, not future verified work.

---

### 17.3 Exact native configuration and prerequisites

| Node | Type/version | Selected configuration |
|---|---|---|
| Internal input | Execute Workflow Trigger 1.2 | passthrough, strict Code validation, no external/public trigger |
| Initialize escalation | Code 2 | five false flags: enabled/callerRestrictionVerified/recoveryEvidenceVerified/eventIdentityVerified/rateLimitVerified; actual base/table/private owner/bot IDs remain placeholders |
| Dispatch / Apply response / CORE input / Return result | Code 2 | validated state, exact command/request association using Dispatch.itemMatching(0), native crypto/time; terminal projection only |
| Route | Switch 3.2 | expression mode, numberOutputs=5, output={{ $json.route }} |
| Call CORE | Execute Workflow 1.3 | database workflow locator REPLACE_WITH_WF_CORE_01_ID, each, waitForSubWorkflow=true |
| Pace read / Pace write | Wait 1.1 | timeInterval, one second |
| Airtable read | HTTP Request 4.2 | GET, fixed trusted API/base/Tasks path; complete field-projected list or independent record GET |
| Create task | HTTP Request 4.2 | POST, JSON body={{ $json.call.body }}, no automatic retry |
| Notify owner | Telegram 1.2 | message/sendMessage, fixed validated call.chatId/text, replyMarkup=none, appendAttribution=false, parse_mode=HTML, disable_web_page_preview=true; onError=continueRegularOutput only so failed response is held, not accepted |

Both HTTP nodes: genericCredentialType/httpHeaderAuth unbound; query encoded URL, sendQuery=false; full JSON response, neverError=true, timeout=15000 milliseconds, redirects disabled. No automatic retry/continueOnFail. Telegram uses native credential, no token URL in project JSON; verify credential base URL is official https://api.telegram.org and matches configured owner bot before use. The selected native helper defaults parse behavior/attribution, so explicit HTML is used with entirely markup-free fixed safe text; local source-helper test confirms text unchanged. This is an owner alert, not the future customer-message renderer. No arbitrary HTML/model text is accepted.

Workflow active=false; executionOrder=v1; callerPolicy=none; no credentials/pinData. After separate live authorization, actual WF-CS-01 ID must be the only allowed native caller with restricted editor access, all placeholders bound, official credential host/account verified, event/urgency/durable request identity and rate settings verified, and Phase 1 recovery proven before changing guards. Default guards are not authentication proof. All technical setup/environment-generated values remain pending.

---

### 17.4 Evidence, completeness and proportionality

V-62 verifies limited facts from official n8n@2.49.8 Telegram.node.ts/GenericFunctions.ts plus prior common-node source evidence V-61, RFC 9562 §22, Telegram Bot API sendMessage, and Airtable create/get documentation. Exact URLs/hashes in verification JSON. Sources: https://core.telegram.org/bots/api#sendmessage ; https://airtable.com/developers/web/api/create-records ; https://airtable.com/developers/web/api/get-record ; https://www.rfc-editor.org/rfc/rfc9562.html#section-5.5 . Research 2026-12-03; installed target unknown.

CS4-01..47 are 47 actual local functional/logical passes on final code in Node.js v24.22.3. CS4-S01 checks thirteen unique native nodes, connections/compiled Code, inactive/default guards, no credentials/retry and transport settings. CS4-45 executes generated Initialize/Dispatch/Apply/Return wrappers with native crypto and a stubbed itemMatching; this is not a native n8n engine run. CS4-46 locally invokes the tagged upstream additional-fields helper with mocked context/dependencies and preserved source/license fixture, proving exact selected text behavior only. UUIDv5 is independently cross-checked against Python uuid.uuid5. Boundary/negative cases cover default denial, duplicates/replay, conflicting/busy outcomes, task table membership, partial/redacted fields, immutable readback, rate history, stale/future/calendar dates, sanitization and typed urgency, unknown effects/finish, owner/bot/text/message/date/markup mismatch and strict pending status. Final hash-checked replay passes identically; not counted twice. Initial 45-pass attempt and final hardening history retained within evidence.

The original CS-04 standalone replay and its official-source fixture are historical research inputs, excluded from this package. Its recorded checks remain in WF-CS-04_Verification_v0.1.json; current packaged reproduction is limited to Implementation_Guide.md §7.

| Requirement / case | Exact evidence and limitation |
|---|---|
| CS-07; BR-04/05; TC-CS-02; E2E-04 | CS4-03..20,24..40: one verified task and separately confirmed/pending notification, replay/failure boundaries; real provider/task/runtime not run |
| NFR-03/04; RSK-04/05 | CS4-01,21..23,28..34,41..47; default restricted caller, typed/sanitized fields, deterministic output and response association; native ACL, upstream urgency/event identity and credentials remain pending |
| CS-08 / CS-01 | Supporting task/notification service only; no customer response/model/Telegram/bilingual evaluation performed |

Reuse existing task.escalate/TASK, alert.send/SEND_ALERT, global lock/journal, linked Tasks table and native transports. No new business table, operational schema, storage integration, agent write tool or service. Necessary Code handles stable IDs, strict minimization, source uniqueness, rate counting, complete readback, state/response correlation and exact outcome. Native nodes perform all external actions; no speculative framework/dependency. Thirteen nodes and three embedded helper copies support isolated Code execution. Reconfirm completeness/security after simplification; no essential control removed/deferred.

---

## 18. Customer conversation

---

### 18.1 Entry, fixed authority and bounded intent

Telegram Trigger 1.3 selects message updates only, attachment download disabled, actual synthetic private chat/user restrictions remain placeholders. Selected source checks the native secret header before emitting an update; deployed bot/account/webhook/TLS/host and editor isolation still require independent verification. Native activation at this version drops pending updates; activation is not authorized and must account for any backlog before publishing. There is one trigger per customer bot, distinct from the manager bot.

Accept one exact update_id/message envelope; positive safe provider IDs; private chat, non-bot sender whose ID equals chat ID, trusted configured synthetic chat allowlist (one–ten IDs); nonempty text <=2000 characters, no control characters. Refuse edited/forwarded/reply/attachment/contact/location and unsupported updates, stale messages (>86400 seconds) or future dates. Unknown identity/payload is ignored without outbound activity. Native runtime $workflow.id/$execution.id are validated, never supplied by user/model. Seven internal guards false: enabled, triggerIdentityVerified, syntheticAudienceVerified, executionRetentionVerified, recoveryEvidenceVerified, modelAccessVerified, editorAccessRestricted. They are prerequisites, not proof of authentication.

Native UUIDv5 namespace 4f5c9205-2d7b-4cef-96b7-a8665982a030: cs-event:<verified bot ID>:<provider update ID>; cs-conversation:<verified bot ID>:<private chat ID>; cs-customer-reply:<event UUID>. Separate fresh UUIDv4 ownership token. Fixed CUSTOMER scope. Reply fingerprint includes original bot/chat/update/message/date and question hash, not model output or new execution ID. Same completed event returns prior confirmed delivery without resend; conflict/running/unknown never resumes an uncertain effect. No volatile chat memory, user role, arbitrary workflow ID/URL or model destination.

Deterministic he/en selection: Hebrew characters select he; otherwise en. Recognized product aliases map to existing public IDs; five bounded English/Hebrew policy-topic rules establish relevance before retrieval. >3 topics or no supported topic/product yields clarification; greeting is deterministic. Sensitive contact/card/password/health patterns or personal-order/mutation requests decline before data/model. These conservative text guards are not a comprehensive DLP/identity service. Unknown phrasing clarifies; no claim of general semantic understanding. No personal order access, purchase/payment/refund/stock mutation or fabricated statutory advice.

The parent accepts owner review only for narrow explicit English/Hebrew request phrases (for example 'Speak to a person' or 'אני רוצה לדבר עם נציג'); a model escalation plan alone produces a clarification offering that request. This is the proposed deterministic validation criterion, not agent write authority. Typed minimized issue context is derived from trusted rules; verifiedUrgent=false because a public urgency claim is not verified business urgency. WF-CS-04 retains its High-priority support for genuinely attested urgency; no new urgency rule is invented here. Ambiguous requests are not silently recorded as tasks.

---

### 18.2 Evidence, RAG and constrained model plan

For product requests, fixed Execute Sub-workflow calls WF-CS-03 with {productIds:[]}. Require exact public schema, unique permitted product IDs, safe integer gross agorot/stock, bounded text and correct native digest of asOf/facts. Reject extra/private fields, malformed/unsafe public text, future or >120-second snapshots. That child completes its read-only lock/release before returning; no lock is held across model inference. Filter references to explicitly requested IDs; conservative wired/wireless/USB/Bluetooth/inch matching prevents unsupported recommendations for those explicit attributes. This is limited attribute checking, not a universal compatibility engine. The deterministic reply states actual facts/catalogue options, never an unverified compatibility guarantee. If no eligible product remains, unavailable without inference.

For each one–three trusted policy IDs, run Simple Vector Store Get Many (mode=load), same ai_erp_public_policy_v1_0 key, question excerpt plus approved section/language, topK=3, includeDocumentMetadata=true. Embeddings text-embedding-3-small, dimensions=1536; no unverified metadata filtering or similarity threshold. Policy_Validation_v0.1.js validates every returned passage/metadata against unchanged Approved_Policy_Manifest_v1.0.json and requires that topic in the selected language. Opposite language is discarded only after provenance validation; missing/stale/foreign/altered/duplicate/redacted/malformed/no-score results fail closed. alwaysOutputData ensures empty retrieval reaches the fallback instead of silently terminating. Actual source emits document/score per input. Volatile store restart/eviction/rebuild never implies readiness; do not answer policy from model memory. Existing WF-CS-02 preparation is preserved. Its timeout=30 unit interpretation remains a target/source integration prerequisite; consumer leaves the embedding timeout override unset and uses the bounded workflow timeout rather than asserting unverified units.


OpenAI Chat Model 1.3 uses existing gpt-6-luna candidate, Responses API, no built-in tools/memory/fallback model, 1000 output-token cap, timeout=60000 milliseconds, maxRetries=0, extraBody {store:false}. Official model page supports Responses/structured outputs; actual account access/model performance and selected integration behavior remain untested. No claim of zero provider retention from store=false. Structured Output Parser 1.3 uses manual action/language/refs JSON schema, max six unique refs, additionalProperties=false, no auto-fix. Source Chain 1.9 unwraps parsed objects; accept exactly that schema, never prose or extra authority fields.

Model actions answer/clarify/escalate/unavailable/decline; language must equal trusted selection. Answer must include every required policy ref and at least one eligible product for product requests. Reject unknown, duplicate, unrelated or forged refs. Nonanswer refs must be empty. Deterministic renderer quotes approved policy exactly; formats gross ILS from integer agorot, actual stock and Asia/Jerusalem snapshot, with no reservation promise; preserves original product text, no invented translated specification. Reply <=3500 characters. If full descriptions exceed cap, explicitly omit descriptions, retain exact price/stock/model and snapshot time, and request a single-product question for details; if still too long, safe unavailable. No model-authored prose or invented links reaches customer. Real model accuracy, bilingual relevance/linguistic quality and broader prompt-injection evaluation remain open.

---

### 18.3 Verified recovery context before side effects

Source saveExecutionProgress catches database errors without propagating them; saveExecutionProgress=true alone cannot prove original effect recovery. CS1-66 actually invokes that tagged helper with a failing mock persistence implementation and observes this behavior. Therefore a fixed own-instance readback is necessary, not an administrative extra.

Workflow settings saveExecutionProgress=true, saveDataErrorExecution=all, saveDataSuccessExecution=all, saveManualExecutions=true, executionTimeout=180 seconds, timezone=Asia/Jerusalem. Before escalation, Dispatch emits a bounded recoveryContext containing native execution/workflow/event/conversation IDs, original provider identity/date/question hash/fingerprint and exact sanitized child request. Before final reply, emit a new context containing exact private destination/bot, semantic plain reply, escaped transport text and digest. Do not duplicate raw question or profile names inside that purpose-built context. Platform execution history still contains native upstream input; it is not claimed free of personal metadata. Restrict this proposal to verified synthetic accounts/data and owner-only recovery access.

HTTP Request 4.2 performs GET <trusted fixed own HTTPS base>/api/v1/executions/<native integer executionId>?includeData=true. Header Auth placeholder CRD-INT-01-01 sets X-N8N-API-KEY with execution:read only; no model/user URL or execution ID, redirect/retry, delete/write/retry API. Actual host/credential/account scope is an operator prerequisite. Exact status 200, own workflow/execution, running status and unredacted data required; bounded to 1 MiB. Search only persisted Dispatch run history (<=100), require one exact expected context and reverified canonical hash. Missing/oversized/redacted/stale/altered/failed readback stops before the corresponding side effect. No setting, static flag or previously passed observation substitutes for current proof.

Native n8n Get was considered: selected schema exposes includeData through options.activeWorkflows; its n8nApi credential test calls a credential-schema endpoint. Header-auth HTTP instead provides exact fixed URL/full status/15-second timeout/no redirects with the minimum execution-read key, avoiding a broader credential test scope. This reuses INT-01, no new service/business table/storage system. n8n public API is unavailable on free trial; actual target plan/access and current-running data visibility must be confirmed before enabling.

Retention is still essential: saved contexts and native parent/child execution links must remain owner-recoverable while any related journal operation is unresolved. Selected Execute Workflow source records parent execution/node linkage; actual navigation, permissions, persistence and recovery reconstruction must be proven. Finished execution pruning can remove evidence, so the target retention/backup or exclusion procedure must preserve unresolved contexts before pruning; if the selected Cloud plan cannot provide this, recoveryEvidenceVerified/executionRetentionVerified stay false and deployment remains blocked until an approved durable option is verified. The separately accepted RC-01 owner-only Drive original is now prepared for CS, while native own-execution checks remain supplementary and unchanged. No automatic retry from a failed effect node or blind restart; operator first proves prior execution/provider quiescence, reconstructs original frozen effects and follows authorized controller recovery. This proposal improves evidence preparation, not a claim that global Phase 1 recovery is complete.

---

### 18.4 Controlled escalation and journaled customer delivery

After verified escalation preparation, call fixed WF-CS-04 with exactly eventId/conversationId/eventAt/issueCode/productIds/verifiedUrgent=false. No agent tool or new task implementation. Validate its exact outcome and expected stable TASK-UUID. Acknowledge task only when taskCreated=true; distinguish confirmed versus pending owner notification, verified rate limit and unconfirmed creation. No task/notification result goes to the model. Prepare/persist/read back the final customer reply separately after that outcome.

For every customer reply, acquire stable alert.send with fixed CUSTOMER scope and fresh token after inference/recovery proof. Freeze exactly SEND_ALERT, ref CS_REPLY:<event UUID>:EXEC:<original execution ID>, digest of canonical semantic bot/chat/plain text. This opaque ref preserves the original execution locator for recovery; execution token differs from stable business identity. Require newly recorded intent; already_recorded is not permission to resend. Native Telegram 1.2 sends only to verified incoming allowed private chat using customer bot credential, distinct from owner bot. Escape the entire deterministic body (&/< />), explicitly set HTML parsing, no authored markup, appendAttribution=false, disable_web_page_preview=true, replyMarkup=none. This source-backed correction preserves visibly plain text; omitting parse_mode in the selected native node would default to Markdown. No unsupported 'no parse' parameter or token-in-URL workaround.

Require Bot API ok/result, exact expected plain decoded text, correct private chat ID/type, configured sending bot ID/is_bot, positive safe message_id and fresh provider date; no formatting entities/reply markup. Provider decoding is simulated offline, actual Telegram rendering remains a runtime check. Confirm SEND_ALERT with opaque message reference/hash then successful finish. Unknown freeze/intent/send/confirmation/finish retains lock through hold where ownership is known; never blind resend or report confirmed. Completed journal replay accepts only matching private-chat message reference, no resend. A duplicate may repeat read-only retrieval/inference before the final acquire; external effects remain journal-controlled, no claim of avoiding all repeated model cost.

Terminal internal projection only {status,eventId,replyConfirmed,escalation:{taskCreated,notification}}. Status disabled/ignored/unavailable/delivered/already_delivered. No raw request, chat/record IDs, text or errors returned. An ignored/unavailable event is not evidence a customer was notified. No new payment/order/stock/low-stock/owner authority or Phase 2 change.

---

### 18.5 Exact native graph, association and proportions

| Nodes | Type/version and configuration |
|---|---|
| Customer Telegram update | telegramTrigger 1.3, updates=[message], download=false, fixed chatIds/userIds placeholders |
| Initialize conversation; Dispatch; Apply response; Return status | Code 2; strict state/guards/identity/registry/plan/render/recovery/projection |
| CORE input / Catalogue input / Escalation input | Code 2, project one exact child payload |
| Call CORE / Call Catalogue / Call Escalation | executeWorkflow 1.3, database resource locator fixed placeholder child IDs, mode=each, waitForSubWorkflow=true |
| Route | Switch 3.2, expression, eight outputs, output={{ $json.route }} |
| Retrieve policy | vectorStoreInMemory 1.3, load, shared key, topK=3, exact metadata, alwaysOutputData=true |
| Policy embeddings | embeddingsOpenAi 1.2, text-embedding-3-small, dimensions 1536, no timeout override |
| Model input | Code 2, only prepared prompt |
| Customer plan | chainLlm 1.9, promptType=define/text prompt, hasOutputParser=true, needsFallback=false, batchSize=1 |
| Customer model / Plan schema | lmChatOpenAi 1.3 / outputParserStructured 1.3; exact settings in §18.2 |
| Read saved context | httpRequest 4.2, GET, Header Auth unbound, full JSON/neverError, timeout=15000 ms, redirects disabled |
| Send customer reply | telegram 1.2, message/sendMessage, fixed call.chatId/text, HTML escaped, attribution/previews off |

Exactly twenty nodes, no credentials/pinData/deployment workflow IDs; active=false and callerPolicy=none. Errors/empty outputs from provider nodes are routed as data to strict validation, never accepted as success. No automatic node retry/continueOnFail; onError=continueRegularOutput only routes failure to fallback/hold. One sequential Dispatch/Apply cycle, no parallel merge, one event/model item. Selected Chain source may omit explicit pairedItem, so Apply reads Dispatch.all(0,$runIndex), requires exactly one saved dispatch and response cardinality (policy <=3 validated by helper), then compares exact expected request. Each nonterminal Dispatch has exactly one Apply invocation; terminal has none. This indexed-loop invariant is locally exercised with a stub, still requires actual native verification. Do not add parallelism without reverification.

Reuse CS-02/03/04, original policy helper/manifest and generic controller rather than rebuild. Three embedded helper copies support isolated Code contexts; no framework, autonomous tool, dummy node, new database/table, external storage service or speculative API abstraction. Native nodes perform provider operations; necessary Code binds identity, minimizes data, validates evidence, restricts plan, renders exact facts, controls journal and proves recoverable preparation. The sole new read-only own-execution call addresses an observed source failure mode. Code/config/dependencies and the offline runner are complete for this design; source fixtures remain internal. No unnecessary business feature is introduced.

---

### 18.6 Triple verification and remaining gate

V-63 records exact official n8n@2.49.8 paths/SHA-256 for Trigger, Chain/config/formatter, model/parser, vector load/embedding, progress saver, execution API controller/OpenAPI, credential/native Get; prior shared HTTP/CORE/Telegram source evidence reused. Official model page https://developers.openai.com/api/docs/models/gpt-6-luna confirms published Responses/structured-output capability, not account entitlement. Execution API/authentication/settings/pruning and native all/runIndex documentation are linked in verification JSON; reviewed 2026-12-03. Source excerpts are internal fixtures with original notices, not original implementation or target execution evidence.

CS1-S01 statically checks twenty unique nodes, valid connections, compiled exact Code, default guards/inactive/no credentials, selected fields, no tools/retries and saved-progress settings. CS1-01..70 are 70 observed local functional/logical passes in Node.js v24.22.3: bilingual normal/mixed/three-topic cases, unknown/sensitive/private/group/attachment/date/input boundaries, schema/language/reference/prompt injection/unsupported feature cases, exact policy and catalogue corruption, task/notification outcomes, current persisted-context matching, busy/conflict/replay/uncertain effects, escaped/compact rendering, source progress failure/formatter behavior and generated Code/native crypto/indexed-history stub. Same final checks replayed after snapshot/eligibility hardening, no duplicate counts. Actual tagged progress/formatter source functions run with mocks; providers/model/vector/HTML decoding are synthetic responses. No actual n8n import/loop, webhook, model inference, API/account/credential, SQL/roles/locking/concurrency, persistence/retention or Telegram runtime.

| Trace | Evidence / boundary |
|---|---|
| BR-04; CS-01..08; TC-CS-01/02; E2E-04 | CS1-01..65/68..70; bounded conversation, exact public evidence and task/reply orchestration; actual end-to-end/bilingual model behavior not run |
| NFR-03/04; RSK-05/09; TC-SEC-01 | CS1-12..25,30..46,49..55,69/70; strict minimized authority and evidence; native access/security/model injection behavior not proven |
| NFR-05; RSK-08; TC-TXN-04/05 | CS1-47..67; context proof, no false success/resend; unresolved original effects/retention/quiescence and global recovery remain unverified deployment checks |

The original CS-01 standalone replay and official-source fixture are historical research inputs, excluded from this package. WF-CS-01_Verification_v0.1.json retains the measured outcomes and source hashes. Use Implementation_Guide.md §7 only for the selected self-contained current checks.

---

## 19. Owner manager

Historical manager preparation alignment: WF-MGR-01_v0.3.json is an inactive eighteen-node candidate. At that earlier stage gatewayv0.8 had18nodes/17bindings;currentv0.10 has30nodes/20bindings,as specified in§28. All17planned workflow IDs have inactive candidates. The current owner-only manager uses a bounded chain with trusted analytics orchestration. WF-MGR-03 separately prepares daily08:00delivery. No new workflow ID,business scope or live operation is introduced.

Owner_Manager_v0.1.js supplies deterministic authorization, request interpretation, evidence validation, bilingual rendering and necessary delivery/recovery. WF-MGR-01_Offline_Verification_v0.1.js, its pinned offline dependency manifest and WF-MGR-01_Verification_v0.1.json record 70 final local functional/logical passes M1-01..70, M1-S01 static graph/config check and V-64 limited primary source review. All 630 earlier verification records are preserved. No target import, native loop, model inference or live provider/database/platform execution. SVGs are original design representations, not captured screenshots.

---

### 19.1 Two fixed owner entry paths

Private manager Telegram Trigger v1.3 accepts message updates only, no download, actual configured chat/user restrictions placeholders. Validate one exact update_id/message envelope, positive safe update/message IDs, private chat.type, configured owner chat.id AND sender from.id, non-bot sender, nonempty <=2000-character text without control characters; reject edited/forwarded/reply/attachment/contact/location payloads, extra root fields, >24-hour or future messages. Owner bot CRD-INT-07-01 is separate from customer bot. Native trigger secret verification does not establish deployed account/host identity: actual bot, webhook, private recipient and editor isolation remain unverified deployment checks. Unauthorized requests cause no data/model/reply call.

Trusted internal Execute Workflow Trigger v1.1 passthrough accepts only {operationId:UUIDv4,kind:'manager.chat',payload:{message},principalScope:'OWNER'}. The role field is a normalized contract assertion, not authentication. Actual app server OIDC issuer/subject allowlist and expiry, protected header-auth gateway and native WF-MGR-01 caller allowlist restricted to the actual WF-APP-01 ID must be independently verified before use. Default callerPolicy=none. No arbitrary direct webhook/tool/model access or user-selected scope/workflow/destination. $workflow.id/$execution.id are trusted native metadata, validated before use.

Eight false internal flags: enabled, analyticsContractVerified, modelAccessVerified, editorAccessRestricted, telegramIdentityVerified, gatewayIdentityVerified, executionRetentionVerified, recoveryEvidenceVerified. Common four plus gatewayIdentityVerified govern app path; common four plus Telegram identity/retention/recovery govern Telegram. App-only use does not require owner bot credentials or execution-read key. Flags are prerequisites, never proof of authentication. Runtime/import/credential IDs and all bot/user/chat/API-host values remain placeholders; native crypto requires verified Code runner allowlist. No credentials included.

---

### 19.2 Query and civil-period interpretation

Conservative deterministic English/Hebrew rules select sales, profit, inventory, products, receivables, leads, tasks or summary. Multiple areas or explicit summary requests select summary. Generic report/recommendation with a named single area keeps that area. Greeting/unknown/ambiguous date syntax returns fixed help before analytics/model; recognized mutation/credential/customer-detail or email/URL requests decline. Hebrew detection uses Hebrew characters. These text rules are bounded implementation choices, not a universal semantic or DLP classifier. Actual bilingual accuracy and adversarial evaluation remain unverified.

Interactive default current Asia/Jerusalem civil day. Supported explicit YYYY-MM-DD dates: one day or inclusive start/end, valid calendar, start<=end<=today, at most 366 inclusive days. Supported relative periods: today, yesterday, this month, last month, last7/30 days, this year and documented Hebrew equivalents. Conflicting/multiple periods, >2 dates, week/quarter, non-ISO dates or named month requests clarify. No arbitrary date expression from model. Native Luxon DateTime in explicit Asia/Jerusalem zone converts local start midnight and next local end midnight to UTC after calendar addition; spring/fall days can be 23/25 hours. No fixed UTC offset or fixed 24-hour day arithmetic. Caller/server current clock and target timezone data must be verified. WF-MGR-03 previous-completed-day default remains unchanged and pending.

---

### 19.3 One analytics implementation and strict report registry

Use the approved controlled-prefetch alternative (Agent §8), because trusted autonomous tool provenance is not independently established. Trusted parent calls existing fixed WF-MGR-02_v0.4 once with fresh native UUID and exact {operationId,principalScope:'OWNER',query:'summary',startDate,endDate}. The child already reads all nine tables for any query; one summary avoids duplicate reads or inventing public IDs from display names. Child releases its existing coherent read lock before returning; no lock across model inference. Never replay old read data. Parent selects only requested metric groups after validation; no customer records, raw task titles, current product UnitCost, raw tables or credential values reach model. App and manager continue to share the same K/M analytics functions. No separate KPI calculation implementation.

Require exact child operationId/status/data, success only, exact summary keys, matching exclusive UTC period and nonfuture <=120-second asOf. Validate safe integer amounts/counts, historical profit<=revenue (negative profit/margin allowed), null zero-denominator ratios, cohort/retained-link conversion and allowed current lead statuses, all three unique public inventory IDs, stock arithmetic, ordered productSales names/quantities, all best-selling ties, exact active low-stock alerts and count consistency. Extra fields/private data or any malformed response fail closed. Arithmetic here checks source consistency only. Product names may repeat; pair productSales and inventory by the exact shared projection order and use inventory IDs, never match names as identifiers.

Revenue excludes VAT and uses Paid orders/confirmed PaymentDate inside period. Profit uses captured order-line historical costs, not current catalogue costs. Outstanding is Reserved unpaid gross total including VAT at snapshot. Inventory, active low-stock and open/in-progress tasks are current snapshots. Lead conversion uses created cohort with retained linked-customer conversion even if later Unsubscribed; current status counts explicitly labeled snapshot. Empty denominator N/A and all best-selling quantity ties preserved. Reports show civil start/end, Asia/Jerusalem, asOf and units. Source product names and lead status enum remain source text with translated labels; do not invent translated source labels.

Construct request-local OWNER:<group>:SHA256 IDs from exact asOf/period/query/kind/rendered facts after validation; no registry cache or model-created 'verified' property. Narrow area gets one metric group; summary gets six, with products folded into sales. At most three optional deterministic suggestions: review verified active low stock, unpaid orders or open tasks. They are labeled suggestions for review, never transactions or evidence of causes/trends. Source validation replaces, rather than blindly invoking, the earlier illustrative generic plan helper.

---

### 19.4 Bounded model and deterministic response

Basic LLM Chain 1.9, OpenAI model node 1.3, existing gpt-6-luna candidate with Responses, no built-in tools/memory, store=false extraBody, max1000 output tokens, timeout60000ms, zero retries. Structured Output Parser1.3 manual JSON schema, no auto-fix; exact action/report|clarify|unavailable|decline, expected he|en, <=10 distinct refs. Model input contains only bounded original question, language, trusted area/period/asOf and selected metric/recommendation display registry. No Telegram profile/chat/event/execution/recovery IDs, raw task titles or unit costs. Prompt text/data are untrusted instructions. Account/model entitlement and inference remain unverified.

Require every selected metric ref for a report; optional refs only supplied recommendations. Unknown/stale/forged/missing refs, arbitrary prose/fields/actions, duplicates or wrong language yield unavailable. No model-generated amounts, math, destinations, writes or business tools. Native source formatter may omit pairedItem; one sequential Dispatch/Apply loop reads exact Dispatch.all(0,$runIndex), one response item only, no concurrent merge or assumed itemMatching provenance.

Deterministic integer-agorot/he/en renderer controls all facts, order, labels and two-decimal currency/percent output. Negative profit allowed, undefined ratios N/A. Report freshness rechecked after inference and before Telegram journaled delivery. Maximum3500 characters; oversized output explicitly requests one area, never silently truncates facts. App returns {operationId:original,status:'succeeded',data:{asOf,answer}}. Invalid analytics/model yields unavailable/data:null. Telegram uses canned verified-unavailable response where safe, never invented report. No task/order/payment/stock updates. Generic model clarification/decline templates disclose no figures.

---

### 19.5 Separate Telegram delivery and recovery

Telegram only: namespace4f5c9205-2d7b-4cef-96b7-a8665982a030; event UUIDv5 name mgr-owner-event:<verified bot>:<update_id>, stable reply UUIDv5 mgr-owner-reply:<event UUID>, fresh ownership UUIDv4. Fingerprint covers OWNER scope, bot/chat/user/update/message/date and question hash, not new execution ID or model output. Prepare exact bounded text/digest and recoveryContext with trusted original execution/workflow/event/request identities, question hash, period and immutable text/destination. No raw question in recoveryContext. Native state includes the question for inference; actual execution retention/redaction/access remains sensitive and must be verified.

Before any outbound owner reply, fixed own HTTPS /api/v1/executions/<native integer ID>?includeData=true via HTTP4.2 GET with execution:read HeaderAuth placeholder, full JSON/status, neverError, timeout15000ms, no redirects/retries. Require HTTP200, current running same execution/workflow, <=1MiB, <=100 Dispatch histories and exactly one byte-equivalent expected prepared context with correct digest. Progress flags alone insufficient: existing tagged source may swallow persistence errors. No proof means no CORE acquisition/send. App path never calls readback or Telegram.

Separate OWNER alert.send operation, freeze one SEND_ALERT with ref OWNER_REPLY:<event>:EXEC:<original execution>, exact chat/bot/text digest, record intent, send fixed owner bot/private chat, confirm exact provider chat/bot/message/date/plain visible text, then finish. Whole-body HTML escaping with explicit Telegram1.2 HTML, attribution/previews disabled; no fabricated no-parse option. Provider decoding is simulated locally. Busy/running/conflict/unknown never blindly resumes; completed exact journal returns prior delivery without resend. Ambiguous freeze/intent/provider/confirm/finish holds owned operation and returns outcome_unknown. Native loop/cardinality/correlation, exact source contract validator, stale snapshot and replay paths checked offline; no database/provider delivery claimed.

Default workflow saves progress, success/error/manual data, timeout180s, callerPolicy none, active=false, no credentials/pinData. Actual API plan/access, deployed version, native save visibility, original unresolved-context retention, owner-only ACL/redaction, parent/child links, provider quiescence and authorized manual recovery are blocking. Preserve original context until every unresolved journal is reconciled before pruning. Public API unavailable on trial in prior source review; target plan unverified. If durable recovery cannot be established, guards stay false pending governed solution. Existing server60-second HTTP timeout versus parent/child/model worst-case budgets needs target timing verification; read-only app timeout returns unknown safely and new requests need fresh IDs. This candidate does not claim a live latency guarantee.

---

### 19.6 Existing manager gateway action

WF-APP-01_v0.8.json adds two nodes, Prepare manager call and Call manager, plus Switch route6, seven outputs. Exactly the existing normalized manager.chat request, fixed WF-MGR-01 ID placeholder, waitForSubWorkflow=true, one result; normalize against original gateway request, not child claims. G.readResponse permits only manager success {asOf:valid UTC timestamp,answer:nonempty <=3500 plain text allowing newlines}; strict operationId/status/data and non-success null. Wrong IDs/extra fields/control chars/oversize/malformed time fail closed. No public action/schema added. All previously bound branches preserved; three isolated gateway helper bundles preserve the same required contract. Three other actions remain unavailable and ISS-007 remains Open.

Application v0.4 preserves the isolated explicitly synthetic demo gateway and eight owner screens. GC-01 now validates all eight reads, exact references for all twelve writes, matched 400/422 rejections and manual receipt state. Actual OIDC/caller identity, UI rendering and provider timing remain unrun deployment checks. Default gateway enable=false and credentials remain unconfigured; role strings never prove owner identity.

---

### 19.7 Verification, dependencies and proportionality

M1-01..70: actual local original coordinator/generated Code/native crypto/Luxon3.7.2 plus existing WF-MGR-02 K/M and WF-CORE command validator, synthetic analytics fixtures and mocked model/API/provider/history. Covers both auth paths, eight areas/bilingual labels, local civil dates/leap/DST/bounds, source facts/ties/duplicate names/negative/zero ratios, malformed/private/stale data, bounded model refs/recommendations, app-only output, Telegram durable-context precondition/journal/replay/unknowns, native wrapper history association and exact gateway projection. One dispatch reference-aliasing defect found in development and fixed by copying analytics call; final same-case rerun passes, no duplicate counts. M1-S01 graph/config/code compile; V-64 limited source applicability, not installed runtime.

WF-MGR-01_Offline_Dependencies_v0.1.json pins Luxon3.7.2 with npm lock/integrity and exact existing input hashes. Local install needs cached/network dependency; tests themselves no network. Native workflow uses built-in DateTime, not npm installation. Only required helper functions are embedded separately in four Code nodes, plus focused projections/return validator; embedding avoids an unsupported shared local module/runtime service. Required code controls authority, exact contracts, money display, model boundaries and safe recovery. One analytics service reused, no redundant business arithmetic, autonomous tools, vector retrieval, extra database/table/memory/service/workflow. Model plan is bounded per approved logical role, not a claim that an LLM is needed for arithmetic.

Native installed APIs/parameters/expression/loop, current auth/account/retention/provider concurrency/recovery, real model quality, UI timing/security, overall runtime/E2E and technical/academic approval remain pending. Formal cases remain Not run. No new Phase2 deferral. Existing planned gaps are not claimed fixed or approved by this preparation.

---

### 19.8 Sources

Reuse exact tagged n8n@2.49.8 primary source hashes for Telegram trigger/send, Code/history, Chain1.9/model1.3/parser1.3, Execute Workflow/Trigger, HTTP4.2, Switch3.2 and source progress saver/API from prior evidence. V-64 records selected source URLs/hashes and current applicability, official DateTime/timezone/settings documentation, existing candidate model reference and pinned local Luxon API. See https://docs.n8n.io/build/work-with-data/handle-special-data-types/work-with-dates-and-times.md, https://moment.github.io/luxon/api-docs/index.html and https://docs.n8n.io/build/manage-workflows/configure-workflow-settings.md. Repeated prior source/functional evidence not newly counted. Exact final files hash-checked and replayed before storage. Actual selected target versions/account access remain unverified.

---

## 20. Daily owner summary

WF-MGR-03_v0.3.json is an original inactive12-node candidate, completing preparation of all17 planned workflow IDs. No new IDs/business scope or live scheduler deployment. The earlier gatewayv0.8 had17bindings;currentv0.10 preparesall20(§28). Workflow settings: Asia/Jerusalem,executionOrder v1,180s timeout,saveExecutionProgress=true,save success/error/manual data,callerPolicy=none,active=false,pinData empty,no credentials/generated deployment IDs. Formal runtime cases remain Not run; global technical gate NOT PASSED. AI_Agent_Design.md aligns.

Daily_Summary_v0.1.js reuses the existing owner manager's strict analytics contract,registry,renderer,money/date proof and recovery-readback routines verbatim. Existing WF-MGR-02_v0.4 remains sole KPI arithmetic service. Only necessary original scheduled-context/delivery coordination is added; no interactive intent routing or model pipeline. Report area/period/destination fixed by trusted parent. English configuration default with Hebrew supported and checked. These are inactive technical defaults,not verified owner-account configuration.

---

### 20.1 Native schedule and no catch-up

Schedule Trigger1.4 parameters rule.interval=[{field:'days',daysInterval:1,triggerAtHour:8,triggerAtMinute:0}],misfirePolicy='skip',misfireGraceSeconds=30. Source registrar reads node.parameters and provisions that policy/grace. Do not put these fields into an invented settings object. Selected day cron uses a stable node/workflow-hashed second0..59,so08:00 means the configured minute,not a guarantee of second00. Native workflow timezone is Asia/Jerusalem. Publishing/actual activation is not authorized.

Seven false prerequisites: enabled,schedulerIdentityVerified,ownerIdentityVerified,analyticsContractVerified,editorAccessRestricted,executionRetentionVerified,recoveryEvidenceVerified. Verify actual published schedule/engine/clock/timezone/native node configuration,recipient/bot identity,access isolation and current API/recovery capabilities before enabling; flags are not proof. The daily-summary branch has no webhook/manual entry; the added internal stock-maintenance input is separately allowlisted and cannot trigger a summary (§29). Native $execution.mode must be production (manual exposes test),and native workflow ID/execution ID validated. A mode/scope field in input grants nothing.

Require one exact native11-field schedule item: timestamp,Readable date,Readable time,Day of week,Year,Month,Day of month,Hour,Minute,Second,Timezone. Strings bounded/no control characters. Timestamp must be valid offset ISO,correct Israel offset at that instant,same current local date,08:00 local minute in event AND native current clock,not >1s future or >30s old. Year/day/hour/minute/second/timezone labels agree. Human-readable month/day/date text not used for authority or period. Manual/late/malformed events skip before analytics/effects. No arbitrary report-date override or automatic catch-up.

Important source distinction: durable buildScheduleTriggerItem uses scheduledFor; legacy ScheduleTrigger emission uses current clock. Both have same envelope. Therefore JSON timestamp alone cannot prove missed-run behavior across engines. Native skip policy/effective grace/publication and engine verification are mandatory,schedulerIdentityVerified stays false until proved. Native scheduler may clamp grace to allowed instance bounds; parent current-minute/30s checks remain fail-closed. Missed reports require separately approved manual policy,not silent replay or invented previous data. Native scheduler/failure/restart behavior has not been executed.

---

### 20.2 Fixed previous completed local day and report

Compute previous completed Asia/Jerusalem civil day from trusted start clock,startOf(day).minus({days:1}); inclusive date bounds passed to existing analytics; UTC range starts previous local midnight and ends next local midnight exclusive. Local calendar addition before conversion; spring/fall report days can have23/25 hours. No fixed UTC offset or86400000 subtraction. Daily report period and current asOf snapshot explicitly distinct.

One fresh UUID read {operationId,principalScope:'OWNER',query:'summary',startDate,endDate} to fixed existing WF-MGR-02. No stale completed-read replay. Child acquires/releases its coherent read lock before returning; no lock across preparation or outbound delivery. Reuse exact summary whitelist,period/freshness<=120s,integer/ratio/stock/cohort/tie/alert consistency,three unique public products and positional duplicate-name handling from §19. No raw customer rows/task titles/unit-cost records in report. Existing captured historical costs,VAT bases,negative profit,N/A ratios and all best-selling ties preserved. Parent consistency validation is not a second analytics calculation.

The optional model path in §19 is not selected. A fixed daily report does not need another model to choose mandatory sections; deterministic renderer includes all six verified metric groups and the existing eligible rule-generated review suggestions. No LLM/model credentials/tools/inference/fabricated model-failure tests. This is already the permitted deterministic report path,not a scope change or Phase2 deferral. Actual future optional model integration would require separate technical verification; it is not implied by this candidate.

Missing/malformed/stale/inconsistent analytics produces an explicit English/Hebrew unavailable daily notice with report date,never invented,zero-substituted or silently partial figures. Oversized report fails to that unavailable notice. Available zero activity remains real zero and N/A where defined. A3500-character ceiling applies. Fixed existing review suggestions never create tasks,orders,payments,stock changes or automatic replenishment. No low-stock fallback scan added; earlier proposed scan remains unimplemented/unapproved.

---

### 20.3 Original-context proof and separate owner delivery

Namespace4f5c9205-2d7b-4cef-96b7-a8665982a030; event UUIDv5 name mgr-daily-event:<configured owner bot>:<configured private chat>:<reportDate>; reply UUIDv5 mgr-daily-reply:<event UUID>. Fresh ownership token and analytics UUID. Fingerprint covers OWNER alert.send,daily purpose,workflow/bot/chat,reportDate,exact UTC period and configured language. Different language/workflow under same daily purpose conflicts instead of sending a second report. Stable identity does not include new native execution ID or refreshed snapshot. Independent Python UUIDv5 reference checked locally.

Prepare exact deterministic text,whole-body HTML escaped text,chat/bot/text digest and daily recoveryContext with original native workflow/execution,event,scheduledAt,startedAt,reportDate/period,language,availability and deadline. No fabricated inbound Telegram update/message/user IDs. No raw question exists in scheduled context. Same own-execution HTTPS GET readback as §19: execution:read HeaderAuth placeholder,includeData=true,full JSON/status,15s timeout,no redirects/retries. Require HTTP200,current running same workflow/execution,<=1MiB,<=100 Dispatch histories and exactly one identical prepared context with valid native digest. No saved proof means no CORE acquisition/send; progress flags alone insufficient.

Separate OWNER alert.send freezes one SEND_ALERT ref DAILY_REPORT:<reportDate>:EXEC:<original execution>,exact immutable digest. Record intent,send fixed configured owner bot/private chat via Telegram1.2 with explicit HTML,attribution/previews disabled; verify returned private chat,bot,message ID,date and exact intended plain text; record confirmation and finish. Unknown freeze/intent/provider/confirmation/finish holds owned operation,no blind resend. Busy/running/conflict/recovery outcomes never automatically resume. Completed journal returns already_delivered without resend; reportAvailable=null because prior content availability is not inferred from only its resultRef. Reports are read-only business information; delivery journal is necessary operational state.

Recheck120s snapshot freshness and180s original execution budget before acquisition/freeze and after recorded intent before send dispatch. Unavailable notices also obey delivery budget. Checks do not prove native queue/provider timing; installed execution/latency limits remain unverified deployment checks. Final confirmation/finish still required after provider result; no automatic cleanup of unresolved effects. Preserve original prepared daily context and links until journal reconciliation before pruning,verify owner-only retention/redaction/access and provider quiescence/manual recovery. Actual API plan,scheduler/native loop/persistence/role/provider and target timing remain unrun and unapproved.

Terminal internal status is exact {status,reportDate,reportAvailable,delivery}: disabled/skipped/unavailable/delivered/already_delivered/outcome_unknown; availability true/false/null,delivery none/confirmed/unknown. A delivered unavailable notice has reportAvailable=false; it is not proof of available metrics. No customer-facing gateway change or new app endpoint.

---

### 20.4 Triple verification and next scope

M3-01..44:44 actual local functional/logical passes using frozen synthetic clock,original generated Code/native crypto/Luxon3.7.2,existing K/M KPI and CORE validator with mocked child/API/history/Telegram. Checks include he/en reports,previous-day PaymentDate boundaries,zero versus unavailable,local date/leap/23h/25h DST,native schedule-envelope/manual/late rejection,independent UUID reference,purpose isolation,strict report integrity,persisted context,journal replay/unknown sends,deadline/freshness,HTML,exact native Dispatch-history wrappers. Reused report routines compared verbatim to current Owner_Manager_v0.1.js; earlier tests not recounted. Actual tagged cron-generation and skip/grace-resolution helpers invoked locally; enum/logger stubs explicitly used. No running scheduler or engine timing proof.

M3-S01 checks12-node inactive graph/native parameters/compiled Code/no credentials/model/tools/retries and existing source contracts. V-65 limited primary-source applicability covers n8n@2.49.8 ScheduleTrigger1.4,GenericFunctions,durable task/registrar,native execution mode,existing Execute/HTTP/Telegram/Switch/progress sources,official Schedule Trigger/timezone docs and Luxon API. Native scheduling,publication/effective policy,account/roles/keys,retention/native queue/provider/recovery and real target runtime remain unverified. Source fixture contains narrow third-party functions plus license,internal verification only and excluded from original academic/application/release package. Offline dependency manifest pins existing Luxon lock/integrity and exact prior inputs; no added target package.

---

## 21. Owner read projections

WF-MGR-02_v0.4.json and WF-APP-01_v0.8.json reuse existing workflow IDs,10 and18 nodes respectively,and unchanged node identities/types/versions/connections. Existing route3 now also binds customers.list,leads.list,orders.list,finance.list,tasks.list. All20 existing actions now have inactive bindings; customer.create,customer.update,task.update are now prepared in the gateway handler. No mutation added. All17 planned workflow IDs retain inactive candidates. No target platform/API/SQL/model/import/deployment or user repository operation;technical gate NOT PASSED.

Owner_Read_Contract_v0.1.js is original shared validation/projector source. The wire-only factory is embedded in existing gateway Code wrappers;required factory/projector functions are embedded in existing analytics wrappers. Retained adapter A,ledger validator L and sole KPI K business functions remain verbatim;unused exports/declarations are removed; no second business analytics implementation,new store/table/workflow/integration/dependency/model path. Necessary schema checks at the gateway and Python client validate separate untrusted response boundaries; calculation in Python is limited to exact order-total consistency. Existing model-safe summary and interactive/daily query contracts are unchanged.

---

### 21.1 Identity,query and coherent source boundary

Five internal queries are owner.customers,owner.leads,owner.orders,owner.finance,owner.tasks. Exact request remains {operationId,principalScope:'OWNER',query,startDate,endDate}. Gateway creates query and both current Israel-local date bounds;search is never forwarded to source/formula/SQL. These enums are private projections,not model tools. Existing manager model-plan allowlist is unchanged and excludes them. Neither an input scope string nor ownerReadIdentityVerified flag proves caller identity.

New trusted configuration prerequisite ownerReadIdentityVerified=false gates these five queries before any lock/read. Existing enabled/recoveryEvidenceVerified defaults remain false. Revised gateway and analytics explicitly set callerPolicy='none';before any enablement configure and verify the actual native permitted workflow IDs,owner-only app/OIDC,server Header Auth,editor access and retained execution-data controls. Current no-call default is intentional. Existing execution saving/progress disabled settings remain;actual retention/redaction/access/native error behavior still requires proof. No new credentials or generated IDs. No scope/header value supplied by a requester can enable a candidate.

Same snapshot.read acquisition/empty freeze plan,all nine tables/complete offset pages,existing transport/schema/ledger normalization and validation. Same fixed Airtable endpoints/table IDs,100records/page,at most100pages/table. Complete-or-unavailable;no silent truncation or partial owner list. All pages validated against actual requested offsets,no cyclic/duplicate record reuse;wrong source link/cardinality/ledger or source-time/recovery state blocks the read. Source projection occurs while lock is owned;raw pages/config are dropped before finish,then confirmed release before data return. Required owner data remains in internal state until return;it contains PII for authorized owner reads and must be protected in actual execution retention. No claim that omitted fields automatically sanitize all native execution logs.

Shared K calculates existing financial/stock facts after release using normalized snapshot. Finance outstandingAg uses the existing Reserved-only including-VAT KPI;no new payment/order arithmetic. Read failure uses existing confirmed rejection/release;unconfirmed finish or mismatched correlation returns no data/outcome_unknown. Busy/no ownership does not read. Existing journal/read replay rules retained;fresh read operation required,no stale result reconstruction.

---

### 21.2 Exact source and wire field mapping

Every response has strict UTC calendar asOf (seconds or three millisecond digits),not future and at most120s old at gateway and Python arrival. Exact keys,unique business IDs,allowed status enums,safe nonnegative integer agorot,valid product links and bounded arrays are required. Child validates against snapshot asOf;arrival freshness is checked separately. Money is agorot;ID prefixes use approved UUID4/5 domain IDs,not raw Airtable record IDs. No raw record/error/journal/model fields pass into wire output.

| Action | Exact success data and source mapping |
|---|---|
| customers.list | {asOf,rows}; row {id,name,email,phone,address} from CustomerID,Name,Email,Phone,Address. Optional missing/null/empty phone/address becomes ''. Name<=200,email<=254,phone<=100,address<=500 UTF-16 units;control characters rejected. Email trimmed/lowercased and strictly validated;ambiguous normalized duplicate email fails the whole list. |
| leads.list | {asOf,rows}; row {id,name,email,status,consent,consentDate,consentSource,customerId,productInterest}. Existing LeadID/Name/Email/Status/MarketingConsent/ConsentDate/ConsentSource/CustomerID/ProductInterest fields. Missing MarketingConsent only means false per Airtable omitted-false behavior;explicit non-boolean rejected. Missing paired consent evidence means null/null;true requires paired evidence and not Unsubscribed. Retained historical false/unsubscribed consent evidence stays. Timestamp must be timezone-aware,valid and no later than snapshot;consentDate is Israel-local ISO date,not UTC substring. Converted requires customer link;retained link allowed only Converted/Unsubscribed. Resolve one customer link to CUST ID;ProductInterest[] unique<=3,resolves linked Products to sorted existing PRD-001..003. Retain inactive historical interests;no consent-based interest deletion. Name/email/source bounds200/254/500. |
| orders.list | {asOf,rows}; row {id,customerId,status,subtotalAg,vatAg,totalAg,lines}; each line {productId,quantity}. Use validated normalized ledger amounts and exact raw linked customer/product resolution. Paid/Reserved/Cancelled history retained;distinct product lines,positive safe quantities,one to three products;subtotal+VAT=total. No UnitCost or private movement data returned. |
| finance.list | {asOf,payments,documents,outstandingAg}; payment {id,orderId,amountAg,status:'Confirmed'}; document {id,orderId,type,status,url}. PAY-/DOC- IDs must match referenced order UUID and INV/TAX/REC suffix. Amounts use existing validated ledger. Document statuses Pending render/Stored/Sent/Delivery failed only;Recovery required blocked. Exact URL null or https://drive.google.com/file/d/<10..160 ASCII ID>/view,without credentials/port/query/fragment/alternate host. Stored/Sent requires URL;Pending render requires null. URL shape is not proof of private access or actual existence. |
| tasks.list | {asOf,rows}; row {id,title,status,priority}. Existing TaskID/Title/Status/Priority only;title<=500,states Open/In progress/Completed/Cancelled,priority Low/Medium/High. All historical states retained;Description,DueDate,SourceReference,AlertStatus excluded. |

Arrays bounded10000 and duplicate IDs rejected;order lines/interests<=3. Customers/leads search accepts optional<=200-character literal text;after complete validated data,trim/NFC/lowercase substring matching on ID,name,email only. Search never interprets regular expressions,SQL or Airtable formulas;apostrophes/template-like strings are literal. Other three list payloads are exactly empty. Names need not be unique. Email business uniqueness is checked separately per customer/lead table. Source row sorting by business ID yields deterministic lists;search returns independent copied selected rows.

---

### 21.3 Python application contract and limits

Application source v0.3 changes erp_client.py,README.md,offline_test_results.txt and adds test_owner_read_contract.py plus owner_read_fixture.json. app.py,demo_gateway.py,original21-test source,requirements,.gitignore and secret example remain exact existing bytes. Imports stay fixed;do not version individual Python module filenames. Existing synthetic demo bypasses live Gateway validation intentionally and retains its visible fixture label;it is not live-source data. No UI/business mutation or selected dependency change.

New Python exact schema/freshness/ID/status/URL/integer/array/consent/calendar checks match JavaScript,including UTF-16 string bounds and Asia/Jerusalem date. Invalid success returns original requestId/outcome_unknown/data:null. Existing generic client validation for dashboard/inventory/manager and other previous limitations remain open. Actual owner/session persistence,installed selected pins/Streamlit/OIDC,transport timing/PII display/security are not proven. Existing client60s versus child/native nine-table pacing and120s freshness tradeoffs remain unverified deployment checks target integration checks;no speculative retry/timeout change. Three owner mutations remain separate agreed work.

---

### 21.4 Triple verification and remaining work

OR-01..40 are40 actual local functional/logical passes:all five full native module state flows through nine mocked tables/acquire/freeze/release/gateway;complete pagination;private-owner guard;exact identity/query/search/freshness;retained consent/inactive interests/Israel-midnight date;ledger amounts/no cost leakage;document URLs/statuses;task whitelists;malformed source,cyclic pages,read failure,busy/unconfirmed finish;privacy and unchanged existing summary/dashboard/inventory integration;generated default-off initializer. OR-S01 verifies native Code compilation,unchanged graph/IDs/types/versions/connections by baseline digest,embedded-module consistency,17bindings and inactive/caller/save defaults. Original adapter/ledger/KPI equality was also checked directly against v0.2;no earlier suite rerun/count inflation.

OR-PY-01..18:18 actual local Python3.12.16 standard-library checks consuming generated native wire fixtures,including UTF-16 bounds,bool versus integer,calendar/Israel date,120s boundary,identity/key/URL/status/duplicate/limit constraints and response fail-closed behavior. Current requests/Streamlit unavailable;prior21 Python tests/results retained as historical evidence,not rerun or recounted. Native local Node24.22.3/Luxon3.7.2;all services/clock/rows/CORE responses mocked. No target runtime/auth/coherent SQL lock/provider/API/latency/UI acceptance implied.

V-66 records limited fresh official Airtable omission/pagination and Python/Requests contract research plus reuse of selected n8n@2.49.8 exact native node sources. Existing approved database dictionary checked individually;no field/schema invention. Necessary original shared projection/helper and boundary checks only;no new nodes/business stores/model tools/dependencies. Original SVGs rendered/inspected and labeled design representations. Source/evidence hashes and replay dependency lock recorded. Initial harness setup/assertion/fixture corrections are development notes,not extra passed records.

---

## 22. Gateway and application contract

Current gateway WF-APP-01_v0.11.json prepares all 20 existing owner actions. Customer/task mutation rules are in §28; private post-commit stock maintenance is in §29 and adds no public action.

The existing 20-action allowlist and per-action exact schemas remain in the gateway source. Ingress accepts only {operationId: UUIDv4, kind, payload}; server-side transport authentication precedes routing. The trusted gateway assigns OWNER; user payload cannot grant role, choose credentials, raw table/record IDs, SQL or arbitrary target workflows. Customer/lead email identity remains normalized, unique and server-checked. Lead registration includes optional recorded productInterest; selected interest never implies consent. All business mutation decisions remain under the operational controller and frozen effect plan.

Return exactly {requestId,status,data}, correlated to the original request. Non-success data is null. Mutations expose only a validated business reference; read projections whitelist fields and types. The five current private projections share the same coherent snapshot, verify one complete result and current observation time, and never expose raw provider IDs or source costs. Search is bounded literal matching in the owner projection; no user search enters a provider formula. manager.chat returns only asOf and bounded deterministic answer.

The React + TypeScript application uses a same-origin Python API that retains the server-side gateway client. Its isolated sample gateway remains unchanged; rendered UI omits presentation notices. Historical Streamlit references in earlier verification sections identify their original evidence baseline. GC-01 enforces exact action responses, receive-time freshness and immutable pending mutation state. Before dispatch the owner explicitly reviews outstanding operations, prepares one request, downloads its opaque receipt and attests that it is saved. Restore never restores a payload or resends. A manual acknowledgement clears local display only after the operator positively resolves the backend journal; the form itself neither verifies that resolution nor modifies the backend. Connect/read timeouts remain (5,60), not a total deadline or proof of cancellation. See §26 and the application README for exact controls.

No new application dependency or code was needed for this change. Static inspection found no duplicate complete function bodies in app.py, erp_client.py or demo_gateway.py. Separate demo/live boundaries and independent request/response validation remain necessary.

---

## 23. Retained verification and necessary shared code

Historical Consolidation_Verification_v0.1.json, Phase1_Recovery_Verification_v0.1.json and Owner_Mutations_Verification_v0.1.json retain their original inputs, hashes, failures and observations. They are not rewritten or counted again as new coverage. Workbook Verification I–K distinguishes their associations and applicability. The preceding consolidation compared 5,327 helper calls, 83 exceptions and 368 wrapper pairs; these are historical bounded regression evidence.

Independent Code nodes require their own embedded/pruned functions because process-local variables do not persist between nodes. Ingress, child-result and effect-confirmation validation protect distinct trust boundaries. Native nodes handle transport, pacing, scheduling, routing and model invocation; Code retains only deterministic money/state/identity/evidence checks and adapters. FIN-02 and SAL-05 share planning semantics while restricting different operation families. Current changed source is specialized idempotently, with no undeclared bindings or duplicate nodes/edges. No application package is added.

---

## 24. Visuals and release readiness

assets/n8n/index.html contains 17 canvases, 263 node panels and 280 PNGs, matching SVGs, exact native source JSON, full HTML parameter viewer and native icons/license. Source hashes, node IDs, ports/edges, parameter hashes and all PNG decoding match the current release. These are labelled design representations, not captured n8n screenshots or execution evidence. The folded panel is an excerpt; full code/settings remain in JSON/HTML.

Existing functional gaps ISS-005/008 are corrected within prepared scope. Bidirectional traceability and the current working guides are reconciled. The README, folder structure and file links are assembled. Final release approval remains separate. No GitHub operations or live activation are authorized. Account/credential/caller/retention, actual native/SQL/provider/model behavior and UI/OIDC retain their precise setup-verification boundaries; no fabricated runtime result is implied.

---

## 25. Shared original-effect retention and manual recovery contract (RC-01)

### 25.1 Status and smallest complete option

The owner accepted manual Phase 1 recovery and authorized this preparation batch. It is now prepared in the eleven external-effect families in the current release table, with GC-01 adopted in the client and gateway. It is not deployed or provider-runtime verified. Existing INT-09 Drive retains one private original per protected operation; PostgreSQL is the sole lock/journal authority and Airtable the sole business database. No new platform, table, public action, workflow, queue or automatic recovery worker.


Native execution history and its existing own-execution readback remain useful independent observations. They are not the sole retained original: finished executions can be pruned and missing/redacted data cannot authorize an effect. Keep existing execution/caller/retention checks until a separately verified replacement proves equivalent protection. No automatic retry from a failed workflow/node is authorized by having saved progress.

A second private copy is unnecessary where a sales original already contains all required content: migrate that one original to the shared record format. Customer/manager records retain only the fixed prepared effect, minimized native identity and required fingerprint inputs; never retain whole profiles, model conversation histories or complete business tables merely for convenience.

---

### 25.2 Exact retained record and digest binding

The retained v2 record is a non-Workspace `application/json` file, maximum 1 MiB of well-formed UTF-8. Its exact top-level keys are:

| Key | Meaning and validation |
|---|---|
| schemaVersion | Integer 2; rejects an unknown protocol |
| operationId | Exact original operation UUID; never regenerated by recovery |
| kind | Fixed allowlisted operation kind from the trusted caller |
| principalScope | Original server-established scope; never authority supplied by the file |
| capsuleFileId | Provider-generated file ID obtained before serialization; actual retrieved file must match |
| contractRelease | Exact archived original implementation release/hash from the independently trusted release inventory |
| effectiveAt | Original acquired effective timestamp; recovery never assigns a new business time |
| request | The operation family's minimum normalized fingerprint preimage, not arbitrary received input |
| effects | Ordered exact objects `{step,ref,semanticEffect}`; at most the existing 64 planned effects |

Each `semanticEffect` uses the original family's verified effect contract: exact intended business IDs, fields/links, amounts, recipients, prepared text/content and necessary source evidence. Derived provider record IDs not yet allocated are not invented: retain stable business links and resolve them only from positively confirmed predecessor observations. Do not recompute prices, consent evidence, document numbers, original message language/text or timestamps from a later snapshot. Recheck current permission, consent and freshness before a still-unperformed effect; a sealed old record cannot override revoked authority.

Let B be the exact stored UTF-8 bytes and H be SHA-256. The prepared digest protocol v2 is:
```text
contextDigest = H(B)
plan[i] = {
  step: effects[i].step,
  ref: effects[i].ref,
  digest: H(existingFamilyCanonicalize({
    contextDigest: contextDigest,
    effect: effects[i].semanticEffect
  }))
}
```

The file contains neither its own digest nor the resulting frozen-plan digests. This avoids a self-referential hash. A reader hashes the downloaded original bytes without reformatting, normalizing line endings or reserializing JSON, then reconstructs every expected step digest using the independently trusted original family/version. Compare the complete ordered array against PostgreSQL's immutable `expected_plan`, including exact steps, references and digests. Reject any addition, omission, reordered step, altered request/time/release/destination/value or ambiguous file. Independently recompute the original request fingerprint and compare it with the journal's kind/scope/fingerprint. File metadata, an `appProperties` hash, a receipt or an operator-typed assertion is not the independent anchor.

This changes trusted caller digest preparation and boundary guards, not PostgreSQL plan shape or function signatures. The shared boundary verifies the original family plan and effect before replacing its internal raw digest with the v2-bound journal digest. Legacy helper hashes remain internal business-validation checks; they are not the v2 journal authority. Existing v1 records retain their exact archived algorithms/evidence and are never wrapped or reinterpreted. Native builders, guards, tests and matching views were revised together in this preparation batch.

No token, password, gateway key, bot secret, OAuth credential, SQL connection string or n8n API key belongs in the retained record. Preserve only required synthetic data under owner access; routine logs contain opaque IDs and sanitized states. The content hash is pseudonymous, not anonymization.

---

### 25.3 Preparation, storage and the first effect

1. Authenticate, validate and acquire the existing global journal/lock. Only positive `acquired` ownership permits preparation. Retain the original operation ID, scope, fingerprint and effective timestamp.
2. Read the necessary complete authoritative data and prepare all required effects. Obtain the proposed private file's ID; construct bounded B once and calculate the v2 plan. Verify necessity and completeness, then call the existing `freeze_plan` with that exact array.
3. Create B under the fixed owner-only recovery folder using the pre-generated ID. Verify the folder and file's actual owner, parent, type, size, full ACL and exact content; paginate permission/list checks to completion. Reject group/domain/anyone permissions, unexpected inherited access, a shared-drive variant not covered by this design, extra access or missing information. Drive permissions are inherited; a private-looking child name is not protection.
4. GET the stored bytes and independently compare them with the prepared B and the frozen-effect bindings. Retain the original context before the first **business or outbound communication** intent. Failure, unknown upload outcome or mismatched readback means no such effect may start. Keep the lock until safely reconciled; do not invent successful storage.
5. For each effect, verify current prerequisites, record exact intent, perform once, independently verify the provider/business result, then confirm with evidence. Continue only in frozen order. Final invariant checks precede `finish`.

Writing the private original is operational evidence preparation, outside the v2 business plan. Sales v0.3 now freezes only SEND_INITIAL/SEND_FOLLOWUP and LEAD_STATE after full original preparation; STORE_ORIGINAL was removed from its business plan. Its raw message, mailbox count, MIME, thread and consent verifiers remain. A subsequent consent withdrawal can reject only before any unresolved/confirmed business effect, with the original execution safely controlled; it never erases a send. Exact initial, permitted follow-up and withdrawal paths were checked locally.

A private file's existence or a Drive 409 is never sufficient. For a positively matched pre-generated ID, official Drive semantics support duplicate-safe creation; any authorized manual retry must use the exact same ID and bytes and verify the result. Do not generalize that guarantee to Airtable, Gmail or Telegram. No automatic provider retry is introduced.

Rejecting before any business intent/effect is allowed only after verifying the original execution cannot continue and the journal has no confirmed or unresolved business effects. A missing private file alone proves neither condition. If a business effect is confirmed, an intent is unresolved, or continuation is possible, hold; never reject merely to release the lock. Read-only snapshots retain their existing empty plan and fresh operation identity; no private copy of their owner data is required.

---

### 25.4 Manual reconciliation procedure and roles

Manual recovery remains Phase 1; automatic recovery remains the approved P2-01 deferral. For each operation:

1. Stop/prevent the original and child executions and queued redelivery. Independently prove no outstanding provider request can still mutate resources. Timeout, a stopped parent, elapsed time or an absent record is insufficient; unknown means hold, possibly indefinitely.
2. With the separate recovery role, read the original journal and lock. Preserve operation ID, kind, scope, fingerprint, immutable ordered plan, steps and original acquired_at; recover never changes that effective time. Record old execution linkage without retaining credentials or bearer tokens.
3. Locate `<operationId>.json` only in the fixed owner-only folder. Complete all list/permission pagination, require incompleteSearch=false, one matching file, correct actual file ID, owner, parent, non-Workspace type, size and complete owner-only ACL. Reject shared-drive, extra/group/domain/anyone access or uncertain inheritance. Obtain the independently archived original release inventory; do not trust a file's own release claim.
4. Download exact bytes, without JSON reserialization/newline normalization. Run `node Manual_Recovery_v0.2.js ORIGINAL_FILE INDEPENDENT_JOURNAL_JSON TRUSTED_CONFIG_JSON`. The tool checks identity, original fingerprint, exact-byte root and all frozen digests. Inputs must come from independent authorized observations, not arbitrary attachments. Its output deliberately leaves providerVerified, permissionsVerified and transferAuthorized false: it does no networking, SQL, replay or unlock.
5. Compare fresh authoritative provider state with the exact archived family helper and retained semantic effect. Finance/inventory use the original adapter's normalized fields, links and integer amounts; lead effects use normalized fields/links; documents use exact HTML/MIME plus normalized document and owner-approved recipient; sales uses raw MIME/thread/current consent and deterministic transition; Telegram uses the prepared plain/escaped text and provider identity. Never regenerate originals with a model or changed partial database snapshot. Current prerequisites still apply.
6. Save a minimized private incident with incident UUID, operation ID, opaque operator authority/time, old/new execution linkage, exact observations and per-step disposition. Filename `EV_<incident UUID>.json`; locator `EV:<UUIDv4>:<SHA256-of-exact-bytes>` fits 160 characters. Compute it after serialization and exclude its own hash/locator from the bytes. Verify exact readback, ACL and unique match. Exclude secrets and unnecessary duplicate personal data. Preserve original plus separate append-only resolution/history; do not overwrite incident history.
7. Only after independent quiescence, original and evidence verification, apply the bound statements in Manual_Recovery_Provisioning_v0.1.sql using a new recovery token. The role receives SELECT on the two tables and EXECUTE on recover/progress/finish only; no acquire/freeze_plan, direct writes, schema ownership, runtime/agent access or public endpoint. The SQL template is prepared, not applied or engine-tested. Follow the disposition table below, preserving original step/reference/digest and recording a new intent before any permitted later manual attempt.
8. Verify every frozen step and final links/amounts/statuses/invariants before finish; re-read terminal journal/lock. A transfer or saved incident proves neither effect nor completion. Client manual acknowledgement clears local display only; it cannot prove business success, change the journal or authorize unlock/replay. Retain unresolved originals/incidents until a separate owner retention decision. Partial v1 operations require their archived v1 procedure, never digest conversion.

| Recorded state and evidence | Allowed disposition |
|---|---|
| Confirmed step; fresh exact matching effect | Verify and skip; never repeat it |
| Intent; fresh exact matching effect and safe ownership/quiescence | Confirm the original step with evidence |
| Intent; definitive no-effect evidence and quiescence | Record `not_applied`; a later manual attempt must use the same intended step/reference/digest and record a new valid intent |
| No intent; definitive no-effect evidence and all prior steps confirmed | May prepare the next original intent; never retroactively invent intent for an observed unjournaled effect |
| Absent, contradictory, redacted, stale or unknown observation | Hold and escalate; absence is not `not_applied` |
| Any missing original (except proved pre-effect abandonment below), changed digest, wrong scope/token or possible old activity | Hold; no transfer, replay, rejection or unlock |
| Original ended before any business effect, with no unresolved/confirmed business steps | May reject and release after independent no-effect verification |
| Frozen plan absent after an early crash | Never invent a recovery plan; only a proved pre-effect rejection is permitted |

Narrow pre-effect exception: if the original ended before retained preparation completed, an independently authorized operator may transfer and reject without that missing original only after proving no business intent/confirmed effect exists, all original/child/provider activity is quiescent, and the original verified guards made an unjournaled business effect impossible. This is abandonment, not continuation or a reconstructed plan. Record the proof under the journal operation identity. Any uncertainty stays held.

Ambiguous replies use the existing Tasks owner-review record and exact bounded original retained through RC-01 as specified in §13/29. Stable identity and provider locators bind the task to its original; preserve history and resolve manually through existing task handling. A review disposition never grants consent, sender authentication or replay authority. ISS-008 is corrected in prepared scope. No extra incident service, review worker, business table or model access is introduced.

An unresolved provider outcome can keep the global lock held indefinitely. This is the already documented manual fail-closed availability risk, not a successful recovery or a new implicit deferral. Provider escalation/owner decision may be needed; no design claim guarantees restoration from unavailable evidence.

Do not automatically delete or prune originals/recovery incidents while any lock, child effect, delivery or review remains unresolved. Phase 1 introduces no cleanup worker or arbitrary expiry. After all references are reconciled, retention/cleanup requires an explicit owner decision and preserved audit integrity. This is not a promise of provider WORM storage: immutability is enforced by independent hash validation and access control; loss/tamper causes a safe hold.

---

## 26. Gateway/client response and timeout contract (GC-01)

### 26.1 Envelope and action-specific validation

Keep the existing 20 actions, authenticated gateway and exact response envelope `{requestId,status,data}`. No new endpoint, status-polling action, error object, public recovery action or business database is introduced. Check the original UUID, HTTP/status combination, exact keys, cardinality and absence of binary/extra data before use. No raw provider errors, journal, execution IDs, secrets or recovery content are returned.

| Status | Permitted HTTP | Data and client state |
|---|---|---|
| ok | 200 | Exact action-specific object; write completes only after its business reference matches the original request |
| rejected | 400 or 422 | Null; 400 covers the gateway's current validated-request rejection path, 422 business rejection; clear only after strict matched trusted normalization |
| busy | 409 | Null; this attempt acquired no ownership/performed no business effect; only explicit same-request retry is permitted |
| conflict / in_progress | 409 | Null; keep unresolved identity and block fresh mutation submission |
| recovery_required / outcome_unknown | 503 | Null; keep identity and require reconciliation |
| Any mismatch, malformed response, redirect, transport failure or unrecognized/default response | No accepted pairing | Locally normalize to `outcome_unknown`; no fabricated success or automatic retry |

A raw HTTP error alone is not a trusted terminal business decision. Before dispatch, local authorization can prove no call was made. After dispatch is possible, preserve the uncertain identity unless the complete trusted response proves a matched terminal outcome. Client v0.4 now accepts matched rejected responses on 400 or 422 and rejects booleans/malformed codes, wrong IDs, extra fields and unsupported status/code combinations.

All twelve write actions have exactly `{reference:<expected business ID>}` on success:

| Action | Exact expected reference |
|---|---|
| customer.create | CUST- + original operationId |
| customer.update | Original payload.customerId |
| lead.register | LEAD- + original operationId |
| lead.update / lead.unsubscribe / lead.convert | Original payload.leadId |
| order.create | ORD- + original operationId |
| order.pay / order.cancel | Original payload.orderId |
| inventory.replenish / inventory.adjust | MOV- + original operationId + '-' + original payload.productId |
| task.update | Original payload.taskId |

Do not accept a merely nonempty string or another well-formed business ID. Preserve the existing native gateway's exact expected-reference rule. Its legacy finance/inventory child response does not contain operationId: accept it only through the single-item, fixed-child, waited call tied to the current gateway execution and exact expected reference. Lead child responses already require operationId. Any future child with an operationId must match it; do not synthesize child correlation evidence or accept arbitrary mixed response shapes. Bind against the original caller context, never a returned child role/ID claim.

All eight read actions require exact schema validation at the Python response boundary as well as in the gateway:

| Read action | Contract |
|---|---|
| customers.list, leads.list, orders.list, finance.list, tasks.list | Existing Owner_Read_Contract_v0.1 and five Python typed projections, including 120-second freshness and exact field/status/link/amount rules |
| inventory.list | Exact asOf/rows; exactly three distinct approved products; integer prices/stock/thresholds, active boolean and physical-reserved=available; no extra fields |
| dashboard.read | Exact current gateway aggregate schema, finite integer amounts/counts, ratio/zero rules, three ordered product projections, ties/alerts/open-task consistency; no client business recalculation beyond validating the returned contract |
| manager.chat | Exactly asOf/answer; valid UTC observation, nonempty plain text ≤3500 UTF-16 units, permitted newlines and no control/extra/private fields |

All eight reads now enforce receive-time freshness from zero to 120 seconds and exact UTC timestamp syntax. Inventory, dashboard and manager contracts are enforced in Python; gateway validation for these existing routes is aligned, including exact dashboard best-selling tie IDs. A fresh authorized read uses a fresh operation ID; a read timeout grants no mutation authority.

Three reproduced v0.3 failures—wrong write reference accepted, malformed manager data accepted and matched 400 rejection becoming unknown—remain historical GC-GAP01..03 findings. The v0.4 corrections passed new RC-PY checks. Sales/financial postCommit hints remain internal: business ok does not prove document/email delivery; show separately validated delivery state.

---

### 26.2 Timeout meaning and cross-session manual recovery

Retain the current client connect/read settings `(5,60)`, existing 15-second provider request limits, 60-second model settings and each actual workflow's configured executionTimeout. Do not raise all timeouts or add a polling stack to conceal uncertain outcomes. These are different limits: Requests' read timeout is socket inactivity, not total wall-clock duration; workflow timeout is not a cross-provider cancellation guarantee. Queue/proxy/account limits and actual latency are unverified deployment conditions. No completion SLA follows from these values.

The coherent policy is intentional: the client may stop waiting while the operation is still running or has committed. On missing/invalid response show **“Outcome unknown. The original request may still complete. Retain its ID and reconcile before resubmitting.”** Preserve the exact pending request in the current session; do not create a new UUID, clear uncertainty on navigation/logout, retry a mutation automatically or infer cancellation from elapsed time. A valid busy response permits an explicit retry of the same in-session prepared request; an unknown response does not.

Before future live dispatch, prepare an owner-held recovery receipt with exactly `{schemaVersion:1,operationId,kind,preparedAt}`. Make it available outside Session State before submission and retain it through terminal acknowledgement/reconciliation. It contains no payload, PII, credential or execution token, and grants no authorization or replay right. After reload/session loss, use its identity to request authorized operator reconciliation against the journal and the retained original. Restore pending display only; do not automatically send, reconstruct payload from a receipt, or “retry” by issuing a new operation. Reauthenticate the owner on every later call.

The owner accepts manual Phase 1 recovery. A forgotten/unrestored receipt cannot be discovered by Session State; automatic cross-session discovery/exclusion is not a Phase 1 capability. The operator must review outstanding receipts/journal outcomes before a fresh mutation. This receipt is not a durable server-side outbox. Autonomous discovery/recovery belongs to conceptual Phase 2 P2-01 and remains unimplemented/unverified; do not add an outbox/status service in Phase 1 merely to implement future work.

The receipt is an interface/operating requirement for a later authorized preparation batch; the current app has no export/import gate and is not approved for live operation. No actual receipt, user file, folder, credential or network request was created.

---

### 26.3 Verification, necessity and adoption boundary

Authoritative review: n8n workflow progress/pruning, Drive pre-generated file IDs and inherited permissions, Streamlit WebSocket Session State, Requests timeout semantics and PostgreSQL function privileges. Exact URLs/access date and source interpretation are in Recovery_Client_Contract_Verification_v0.1.json. The byte-root/digest wrapper and manual decision rules above are original project design choices, not capabilities claimed from those vendors.

Static and functional adoption is recorded once in §27 and Phase1_Recovery_Verification_v0.1.json. Earlier Recovery_Client_Contract_Verification_v0.1.json remains unchanged design/model and old-client failure evidence. It is not relabeled as current-code success. Private storage/manual phase selection and prepared adoption are complete for this batch; live setup/runtime and future autonomy remain unclaimed.

---

## 27. Shared recovery implementation and evidence boundaries

Recovery_Contract_v0.2.js validates exact bytes, fingerprints, ordered v2 digest binding and strict file/folder/ACL checks. Recovery_Boundary_v0.1.js wraps the existing dispatch/apply coordinators. Recovery_Adapters_v0.2.js minimizes the originals for each effect family, including low-stock alerts. These sources are embedded/pruned in self-contained native JSON, without a runtime loader or new dependency. Recovery_Release_Inventory_v0.3.json binds current releases and shared hashes; preserve predecessor releases for outstanding original operations.

The boundary verifies folder/complete permissions, pre-generates the file ID, seals the original and freezes the complete v2 plan. It creates/verifies the private original and reads exact bytes before business intent. A 409 requires full existing-file verification. HTTP Request4.2 uses fixed trusted calls, Drive OAuth placeholders, 15,000ms timeout, no redirects/retry, full text response, neverError and explicit output field body. Unknown/error responses fail closed. Private storage ready and family prerequisite flags remain false until independently configured and verified.

FIN-03 keeps the canonical https://drive.google.com/file/d/<id>/view URL and explicit body response field. Store originals retain exact HTML/document context; send originals retain exact MIME/document/owner-recipient approval. Application v0.4 preserves eight screens, the unchanged pins, one immutable request, downloaded opaque receipt acknowledgement, one dispatch and no automatic retry. Only busy permits an explicit same-request retry. Receipt restoration grants neither payload reconstruction nor backend/replay authority. Lost receipts require manual journal reconciliation; no automatic discovery is claimed.

The actual historical RC-A03..05, RC-S03..07, RC-N01..17, RC-G01..10, RC-GW01..03, RC-M01..04 and RC-PY01..18 observations remain in Phase1_Recovery_Verification_v0.1.json and the workbook. Fifty-two functional checks were new in that batch; the 39 previous Python regressions were not counted anew. Those local/mock results never prove provider quiescence or exactly-once delivery. Current targeted correction evidence is in §29.

---

## 28. Owner customer and task mutations

All 20 existing gateway actions retain their prepared bindings. The existing customer/task handler, payload field allowlists and original/intent/readback controls are retained. Owner_Mutations_Verification_v0.1.json contains the original 26 local functional checks and separate source/static evidence; their historical observations are not rewritten. Current gateway stock-maintenance integration is in §29.3.

---

### 28.1 Exact input, fields and business rules

All three actions reuse the existing authenticated POST envelope, immutable owner operation UUID and server-established OWNER scope. No caller can select a table, base, record ID, credential, plan, URL or SQL action. The payloads are exactly:

| Action | Payload | Provider writes |
|---|---|---|
| customer.create | name,email,phone,address | CustomerID=CUST-operationUUID;Name,Email,Phone,Address |
| customer.update | customerId,name,email,phone,address | Name,Email,Phone,Address only;stable CustomerID/Created and reciprocal Orders/Leads preserved |
| task.update | taskId,status | Status only;Title,Description,Priority,DueDate,SourceReference,Created and AlertStatus preserved |

Names are nonblank≤200;email uses the existing strict normalized email validator;phone≤100 and address≤500 permit blank strings. Empty API fields normalize to their specified empty value;no unsupported field is written. Duplicate normalized customer email, missing target, stable-ID collision or invalid terminal task transition rejects before business effects. Ambiguous/redacted/incomplete source data holds rather than pretending uniqueness. New customer creation neither converts a lead nor creates marketing consent. Changing customer contact details leaves historical orders/lead links and consent unchanged.

Task transitions follow Database§5:Open↔In progress;either→Completed/Cancelled. Terminal tasks cannot reopen or switch terminal state. An exact unchanged customer/task request freezes an empty plan and completes as a verified no-op, without provider write or private snapshot. Manual low-stock task closure preserves the current source/episode and AlertStatus;it never resets stock, clears a product marker, creates a new alert or independently authorizes automated recovery; automatic matching-task completion on verified stock recovery belongs solely to §29’s approved stock path. Duplicate task sources/two active low-stock tasks for one product fail closed.

---

### 28.2 Native graph and protected execution

Existing gateway route7 enters Initialize owner mutation→Dispatch owner mutation→Route owner mutation. The latter has five outputs:0 Owner CORE input/Call owner CORE;1 paced Owner Airtable read;2 paced Owner Airtable write;3 Return owner result/Normalize result;4 Owner private recovery. Every provider/CORE result returns to Apply owner response and Dispatch. Original nodes/IDs/types/versions remain;new design IDs are deterministic,not environment-generated IDs. Existing seventeen action bindings and read projections remain intact.

The shared Owner_Mutations_v0.1.js validates input/configuration and prepares one exact semantic effect. It uses the existing RC-01 contract/boundary and email validator, embedded and pruned into self-contained Code nodes. There is no runtime loader. Native nodes own transport,pacing,routing and controller calls. The initializer's enabled,recoveryEvidenceVerified,apiPermissionsVerified,nativeSchemaVerified and private recovery ready guards remain false;Airtable base/table/credential,Drive owner/folder and CORE workflow IDs remain placeholders. Header Auth is still enforced by Owner POST before ingress. These flags are setup gates,not proof by themselves.

Acquire→complete bounded table pagination→validate uniqueness/lifecycle→prepare original effect→freeze exact bound plan→create/verify private original→fresh complete prewrite snapshot comparison→intent→one POST/PATCH→independent GET→complete final table verification→confirm→finish. The before/after comparison preserves unrelated rows and all known immutable target fields. Only the selected original target/effect is retained privately;whole customer/task tables are not copied into the recovery original. Full normalized snapshots are transient state and gateway execution-data saving remains disabled.

POST creates one record;PATCH changes allowlisted fields only;PUT/upsert/delete are absent. typecast=false and returnFieldsByFieldId=false. Fixed base/table URLs;read pagination100 rows/page,100 pages maximum,no truncation;opaque offsets reject cycles. Wait1.1 nodes pace Airtable calls by one second;HTTP Request4.2 uses full JSON responses,15000ms timeout,no redirects/automatic retry,unbound Header Auth. Read and write permission scopes are both required;partial/redacted responses cannot substitute for complete reads. The private HTTP node reuses exact text body/ACL/readback settings. Error outputs return to state validation and cannot authorize an effect.

The gateway workflow timeout is300 seconds,not an end-to-end completion promise. Large/failing calls may outlast the client's unchanged(5,60) connect/read settings. A timeout does not cancel provider work or prove no effect;retain the same receipt and reconcile manually. Unknown freeze/intent/write/confirmation/completion stays unresolved;no blind retry or new UUID. A known replay returns only its exact original business reference and performs no provider effect. New local results require the original operationId and existing exact envelope checks.

---

### 28.3 Sources, verification and traceability

Authoritative sources checked2026-12-04:https://airtable.com/developers/web/api/create-records ;https://airtable.com/developers/web/api/update-record ;https://airtable.com/developers/web/api/list-records ;https://airtable.com/developers/web/api/field-model ;https://support.airtable.com/articles/6292134965-getting-started-with-airtable-s-web-api . They support single-record POST,partial PATCH,field types,empty-field omission,pagination and required read/write scopes. Native schemas/types/parameters and Code globals reuse the exact n8n@2.49.8 sources/hashes in the retained registry;current HTTP docs:https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest . Protocol and business rules are original project design,not vendor guarantees.

OM-01..26 are actual local Code-wrapper/mock-provider checks,including independent unchanged Python-client validation of all three native success envelopes. OM-A01/02 and OM-S01..03 identify source/static checks. New source/native/release hashes are in Owner_Mutations_Verification_v0.1.json and Recovery_Release_Inventory_v0.3.json;old11 effect-family releases remain preserved for unresolved originals. New owner transactions use the new gateway release;never reinterpret old records. No SQL signature/body,model prompt/parser,application source or dependency changed.

Traceability:UI-02/DB-01 customer create/update;UI-07/DB-09 task update/complete;NFR-01/02/03/05/08/10 and RSK-02/04/06/08 for identity,serialization,replay,integrity and manual recovery. Preserve existing planned formal cases;local checks do not make those executed. Exact caller authorization,account scopes,provider empty-field/phone formatting,pacing,item association,SQL driver/native import/UI/OIDC and real failure recovery remain unrun deployment checks. No live business/provider operation was performed.

---

## 29. Existing gap corrections and bounded verification

### 29.1 Durable reply review (ISS-008)

Review task ID is TASK-<stable event UUIDv5>, with SourceReference LEAD_REPLY:<review UUID>. Title is Review sales reply; Description contains the mailbox/message locator and bounded review reason, not the original mail body. Existing Tasks fields suffice; no new schema or public owner action is introduced. The exact Gmail resource is copied into semanticEffect.originalMessage in the owner-only retained original for both review and normal lead effects. Canonical original length is limited to 131,072 characters; the existing supported plaintext body remains at most 16,000 bytes/4,000 characters. Oversized/unsupported structures fail closed; unbounded attachment processing is not claimed.

Before task POST: acquire stable operation, read complete bounded Tasks snapshot, verify uniqueness, freeze TASK plan, verify private original, then record intent. POST uses fields/typecast=false; independent GET verifies identity and exact allowed fields before confirmation/finish. Missing or uncertain proof retains manual-recovery hold. Replays verify terminal identity rather than recreating a task. No raw original is exposed to the model, public task body or application receipt.

trusted_receiver requires mailIngressTrustVerified=true and the actual fixed trusted authservId. Default is false, authservId is an explicit placeholder. The restricted Authentication-Results parser requires aligned dkim=pass and dmarc=pass; malformed, duplicate, forged authserv-id or nonaligned evidence cannot authorize a lead update. RFC8601 requires the receiver trust boundary and removal/control of forged fields; no presence-only header test substitutes for that provisioning. Fixture digest mode remains exclusively synthetic.

---

### 29.2 Low-stock reconciliation and notification (ISS-005)

SAL-10 applies to all three products, including inactive catalogue products. Internal inventory.reconcile in SAL-05 uses SYSTEM:SALES, an empty payload and the existing complete locked stock snapshot. It changes no order/movement and can freeze an empty no-effect plan, perform the final read and finish. It is allowlisted by CORE but is absent from public gateway actions. It reconciles untouched first observation as well as retained episodes. Matching-task completion precedes marker clearance; terminal history/AlertStatus are preserved. A marker/task inconsistency holds instead of guessing.

The existing daily 08:00 Israel trigger fans out to its unchanged fixed daily-summary branch and a validated stock initializer. MGR-03’s added private internal trigger accepts only purpose=low-stock-maintenance and a valid originId. callerPolicy=workflowsFromAList and callerIds=REPLACE_WITH_WF_APP_01_ID restrict the intended caller; internalCallerVerified, ownerIdentityVerified, recoveryEvidenceVerified and enabled remain false. Real plan/caller/engine support must be verified before enabling. The schedule initializer retains the strict production schedule/date/grace validation; no catch-up/autonomous recovery is added.

After SAL-05 reconciliation, MGR-03 scans Pending LOW_STOCK task records under the existing global snapshot lock, then handles each alert through one stable UUIDv5 operation of kind alert.low_stock. One frozen plan contains SEND_ALERT then ALERT_SENT. The exact task/recipient/bot/text and immutable step binding are privately retained before intent. Telegram send confirmation verifies the actual full provider envelope, private chat, expected bot, exact text, date and message ID. Only then may a partial Tasks PATCH set AlertStatus=Sent; an independent GET confirms the marker. Task Status is never changed by delivery. Pending alerts for recovered/closed episodes explicitly say Recorded low-stock episode, not a false current-low assertion. Sent history is skipped. Unknown send or marker outcome holds without resend; manual reconciliation can skip an independently proven send and finish only the remaining original step.

Shared response handling uses Dispatch.itemMatching(0), preserving ancestry across the two existing branches. Execution timeout is 300 seconds; it is neither cancellation proof nor an end-to-end guarantee. Recovery_Contract v0.2 adds only the exact existing domain kind alert.low_stock to the strict kind validator; other underscore-containing kinds remain rejected. Manual_Recovery v0.2 remains a no-network binding inspector. Adapter v0.2 includes stock originals. Planner v0.2 matches the native episode/reconcile plan and supports a verified empty reconcile. New Stock_Alerts_v0.1.js is the minimized business coordinator embedded/pruned into MGR-03, not a service or framework.

---

### 29.3 Gateway integration and component necessity

After a confirmed stock-relevant owner result, APP-01 invokes the private MGR-03 maintenance child and restores the exact confirmed business response even when maintenance is uncertain. Reads, customer/task operations and rejected/unknown business results do not call maintenance. A held maintenance operation still stops later protected work through the existing global lock. No successful business result is reclassified as a failed business mutation or blindly retried.

| Existing workflow | Added native nodes | Purpose |
|---|---:|---|
| APP-01 | 5 | Prepare/route/project/call/restore private post-commit maintenance without changing public response or actions |
| SAL-03 | 1 | Existing paced HTTP path needs a distinct POST for the durable review task; normal PATCH remains separate |
| MGR-03 | 9 | Internal input, two stock initializers, child-call projection/call, Tasks GET/PATCH and two paced transports |
| CORE-01, SAL-05, FIN-02 | 0 | Narrow kind/plan/episode support in existing validators and shared financial semantics |

The 15 nodes comprise six Code and nine native integration/routing nodes. Native scheduling, transport, child execution, waits and routing are reused. Changed helpers specialize idempotently; independent trust-boundary guards remain. Application source/pins, agent prompts/models/parsers and five SQL function bodies/two-table DDL are unchanged.

---

### 29.4 Three checks, traceability and sources

GAP-A01..04 verify official Gmail message/get, RFC8601 receiver trust, Airtable single create/PATCH, Telegram sendMessage and n8n caller-policy documentation/retained selected source. GAP-V01 verifies all 263 node/type/version identities, 103 compiling Code bodies, 335 edges, reachability, retained source hashes and absence of duplicate/unused nodes or bindings. GAP-V02 binds 17 canvases/263 panels to exact current source/parameters/graphs and decoded PNGs. GAP-V03 verifies saved documents/workbook, reciprocal requirement/case links, all node/helper hashes and unchanged historical observations/formal statuses.

GAP-R01..15, GAP-S01..19 and GAP-I01..09 exercise actual current prepared wrappers with bounded synthetic controller/provider data. I07/I08 are static; S10/S18 are affected regression groups, not new business cases. The total is 39 new functional check IDs, two affected functional regression groups and two integration-static checks. The suite covers review persistence/original-before-effect, trust rejection, consent, replay/unknown outcomes, first observation/repeated low/recovery/new episode, task history, pending/Sent/recovered alerts, provider mismatches, daily report and gateway exact-response/default-off/internal contracts. Existing tests for unchanged code are reused rather than broadly rerun.

Sources checked 2026-12-05: https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get ; https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages ; https://www.rfc-editor.org/rfc/rfc8601 ; https://airtable.com/developers/web/api/create-records ; https://airtable.com/developers/web/api/update-record ; https://core.telegram.org/bots/api#sendmessage ; https://docs.n8n.io/hosting/configuration/environment-variables/workflows/ . Selected retained Telegram source confirms full-envelope output; selected interfaces expose callerIds:string. Exact selected public workflowSettings schema retrieval was unavailable; current official enum plus retained interface is bounded source evidence, not native import/plan verification.

Traceability: SAL-04/05/06/10, MGR-07/08, DB-03/09, ARCH-04/09, relevant NFR-02/03/05/07/08/10/11 and existing financial invariants, risks and formal conditions are linked reciprocally in workbook v0.40. Current correction evidence/hashes and limitations are in Gap_Correction_Verification_v0.1.json. Both existing gaps are corrected in prepared scope; final release review remains pending. No actual deployment, sender authentication, email/Telegram delivery, SQL, UI or provider runtime result is fabricated.


---

## 30. React presentation migration

React replaces the retired Streamlit UI across the eight existing screens. No native workflow JSON, node, credential, business schema or gateway action changes in this migration. The same eight reads and twelve protected mutations retain the original request IDs, validation, receipt, timeout and manual recovery contracts. `application/server/erp_client.py` and `demo_gateway.py` are byte-identical to the predecessor. New same-origin HTTP validation wraps those classes; it does not move live business authority into the browser.

Local verification consists of 57 retained Python contract checks plus 12 new API cases, a separate browser-review assertion suite and scoped browser UI observations. Historical verification paragraphs retain original versions and limitations. They are not retroactively React or real-provider evidence. See React_Migration_Verification_v0.1.json and Implementation guide §8 for current scope.


---

## Presentation correction, 6 December 2026

The current n8n visual pack is v0.6. All17 canvases and263 node panels use plain configuration views without repeated presentation warnings. Exact workflow/node/configuration source is unchanged. Detailed methodology and execution limits remain in the testing records. The existing nine web application screenshots are accepted for the demonstration; no additional owner screenshot walkthrough is required. See Presentation_Cleanup_Verification_v0.1.json.
