# RetailFlow – Database design

| Document control | Value |
|---|---|
| Version | 0.15 |
| Date | 2026-12-06 |
| Status | Working physical schema and controller proposal; verification and approval pending |
| Requirements baseline | Product_Requirements.md v1.6 |
| Related design | Solution_Architecture.md v0.16 |

## 1. Data authority and field conventions

Airtable is the single business database, nine tables only. PostgreSQL stores operational locks and request journal; no business amounts, personal data or competing business records. All writes and consistent reads use n8n transaction controller. Synthetic test data only. Exact base/table/field/record IDs are environment-generated; use design identifiers DB-01..09 and DB-xx-Fnn, and record actual IDs during authorized setup. Primary display field is business ID (text); workflow enforces unique stable key while locked, not an Airtable uniqueness constraint.

Field shorthand: T = single line text; L = long text; E = email; P = phone; C = currency ILS, 2 decimals; I = number 0 decimals; N = number (precision specified); S = single select (exact options); B = checkbox; D = date with time, ISO UTC; CT = created time, read-only; U = URL; LK = linked record (API uses record IDs, single target validated by workflow). R = required by workflow; O = optional/conditional; RO = platform-generated/read-only. Reciprocal fields created automatically and not independently written. Field precision is display/entry configuration, not a substitute for input validation. Native links are not manually maintained text keys. No speculative extra business tables. All monetary calculations in integer agorot with explicit half-up rounding for nonnegative sales values, convert to ILS at boundary; VAT percentage stored as number 18.00, not a fractional Percent field. 18% baseline and tax rules need authoritative verification. Reject unsafe integer overflow and nonnumeric/negative monetary data. Timestamps UTC; display Israel local date/time.

---

## 2. Relationship model
```mermaid
erDiagram
  Customers ||--o{ Orders : places
  Customers o|--o{ Leads : converted_from
  Orders ||--o{ OrderItems : contains
  Products ||--o{ OrderItems : selected
  Products ||--o{ InventoryMovements : records
  OrderItems o|--o{ InventoryMovements : sale_reference
  Orders ||--o{ Payments : receives
  Orders ||--o{ FinancialDocuments : documents
  Payments o|--o{ FinancialDocuments : supports
```

Tasks use a validated typed source reference, not polymorphic native links. A valid finalized order has one or more items. Payment cardinality is 0..1 successful payment per order, enforced by n8n; other states may represent recovery only. Each successful sale line has one negative sale movement. Each order has one payment request and, if Paid, one tax invoice and one receipt. Native reciprocal fields are Customers.Orders, Customers.Leads, Orders.OrderItems, Orders.Payments, Orders.FinancialDocuments, Products.OrderItems, Products.InventoryMovements, OrderItems.InventoryMovements and Payments.FinancialDocuments. These are automatically generated links, named accordingly in setup; don't create duplicate links or write inverse fields manually.

---

## 3. Airtable physical field dictionary

Each row includes design field ID, exact proposed field name, type and constraints. All IDs and statuses below are proposed technical conventions within approved requirements, not additional business scope. Required status defaults explicitly set by workflows.

### 3.1 DB-01 Customers

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-01-F01 | CustomerID | T | R primary immutable CUST-<UUID>; stable operation-derived key on creation |
| DB-01-F02 | Name | T | R nonblank |
| DB-01-F03 | Email | E | R normalize for duplicate comparison; validate syntax |
| DB-01-F04 | Phone | P | O preserve international format |
| DB-01-F05 | Address | L | O synthetic address only |
| DB-01-F06 | Created | CT | RO |

Reciprocal Orders and Leads (many). Customer edits by owner only. Lead conversion must link existing matching customer or create exactly one after explicit owner confirmation. Duplicate email ambiguity requires owner review.

---

### 3.2 DB-02 Leads

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-02-F01 | LeadID | T | R primary LEAD-<UUID> |
| DB-02-F02 | Name | T | R |
| DB-02-F03 | Email | E | R normalized duplicate check |
| DB-02-F04 | Company | T | O legacy logical field retained; normally blank for B2C |
| DB-02-F05 | Status | S | New, Contacted, Interested, Converted, Follow-up required, Not interested, No response, Unsubscribed |
| DB-02-F06 | LastContact | D | O only confirmed sends |
| DB-02-F07 | NextFollowUp | D | O eligible contact only |
| DB-02-F08 | CustomerID | LK Customers | O exactly one if Converted; retained on unsubscribe |
| DB-02-F09 | Created | CT | RO |
| DB-02-F10 | MarketingConsent | B | R false unless valid consent recorded |
| DB-02-F11 | ConsentDate | D | O required when consent true; historical evidence retained |
| DB-02-F12 | ConsentSource | T | O required when consent true |
| DB-02-F13 | ProductInterest | LK Products | O multiple permitted |
| DB-02-F14 | FollowUpCount | I | R 0 or 1 confirmed follow-up |
| DB-02-F15 | EmailThreadID | T | O provider-assigned, never fabricated in live use |
| DB-02-F16 | LastProcessedMessageID | T | O latest processed provider ID; journal guards all processed message IDs |

Reciprocal Products.LeadInterests generated from ProductInterest. No marketing send without true consent and permitted status; unsubscribe clears eligibility and next follow-up; one follow-up after three days, no duplicate thread/message processing. Company remains optional to avoid silently dropping a logical baseline field.

---

### 3.3 DB-03 Products

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-03-F01 | ProductID | T | R primary PRD-001..003 |
| DB-03-F02 | Name | T | R |
| DB-03-F03 | Category | T | R |
| DB-03-F04 | Model | T | R synthetic approved description |
| DB-03-F05 | Description | L | R public catalogue |
| DB-03-F06 | UnitCost | C | R >=0 excl VAT, owner/internal only |
| DB-03-F07 | SellingPrice | C | R >=0 excl VAT |
| DB-03-F08 | ReorderLevel | I | R >=0, seed 10 |
| DB-03-F09 | Status | S | Active, Inactive |
| DB-03-F10 | LowStockEpisodeID | T | O current episode UUID, blank when not low; controller-only, not public |

Stock not stored as a competing balance. Physical = sum of InventoryMovements.QuantityChange; available = physical minus quantities of eligible Reserved orders, with intermediate mutations hidden by controller. Reciprocal OrderItems, InventoryMovements, LeadInterests.

---

### 3.4 DB-04 Orders

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-04-F01 | OrderID | T | R primary ORD-<UUID>, stable per create operation |
| DB-04-F02 | CustomerID | LK Customers | R exactly one |
| DB-04-F03 | OrderDate | D | R |
| DB-04-F04 | Status | S | Preparing, Reserved, Paid, Cancelled, Recovery required |
| DB-04-F05 | Subtotal | C | R sum captured line totals |
| DB-04-F06 | VATRate | N | R 2 decimals, percentage points |
| DB-04-F07 | VATAmount | C | R half-up at order level |
| DB-04-F08 | Total | C | R subtotal + VAT |

Preparing and Recovery required are technical intermediate states; not visible as valid business snapshots. Paid only after successful full payment and all sale movements/financial metadata are verified. Reserved counts toward active unpaid reservations; Cancelled cannot become Paid; automatic expiry explicitly deferred (P2-04); owner cancellation or confirmed payment only. Reciprocal OrderItems, Payments, FinancialDocuments.

---

### 3.5 DB-05 OrderItems

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-05-F01 | OrderItemID | T | R primary stable OI-<order UUID>-<product code> |
| DB-05-F02 | OrderID | LK Orders | R one |
| DB-05-F03 | ProductID | LK Products | R one active at order creation |
| DB-05-F04 | Quantity | I | R positive integer, consolidate duplicate product lines |
| DB-05-F05 | UnitPrice | C | R captured excl VAT |
| DB-05-F06 | UnitCost | C | R captured excl VAT, private |
| DB-05-F07 | LineTotal | C | R quantity × UnitPrice |

Immutable once Reserved, except controlled correction during incomplete-operation recovery; no price lookup changes historic orders. Reciprocal InventoryMovements.

---

### 3.6 DB-06 InventoryMovements

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-06-F01 | MovementID | T | R primary stable MOV-<operation UUID>-<product code>; initial seed IDs INIT-PRD-001..003 |
| DB-06-F02 | ProductID | LK Products | R one |
| DB-06-F03 | OrderItemID | LK OrderItems | O required exactly one for Sale; product must match |
| DB-06-F04 | MovementType | S | Initial, Sale, Replenishment, Adjustment |
| DB-06-F05 | QuantityChange | I | R signed nonzero integer; Initial/Replenishment positive, Sale negative |
| DB-06-F06 | Date | D | R |
| DB-06-F07 | Reason | L | R for adjustment, audit justification |

Append-only business movements. No separate reservation movement. Initial +100 each; Sale = negative ordered quantity once per paid item; adjustments require owner reason and cannot make physical less than active reservations. Reconciliation never creates arbitrary balancing entries.

---

### 3.7 DB-07 FinancialDocuments

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-07-F01 | DocumentID | T | R primary stable DOC-<order UUID>-<type code> |
| DB-07-F02 | DocumentNumber | I | R positive, unique within type series, assigned under lock |
| DB-07-F03 | DocumentType | S | Invoice, Tax invoice, Receipt |
| DB-07-F04 | OrderID | LK Orders | R one |
| DB-07-F05 | PaymentID | LK Payments | O required for Tax invoice/Receipt; same order |
| DB-07-F06 | IssueDate | D | R |
| DB-07-F07 | Amount | C | R net order snapshot |
| DB-07-F08 | VATAmount | C | R order snapshot |
| DB-07-F09 | Total | C | R full order snapshot |
| DB-07-F10 | Status | S | Pending render, Stored, Sent, Delivery failed, Recovery required |
| DB-07-F11 | DocumentURL | U | O restricted Drive link, required when Stored/Sent |

One of each type per eligible order; numbers start at 1 per synthetic series, no reuse or deletion, verify max/uniqueness under lock. Receipt template must show full payment, not treat payment as new revenue; educational documents only. Render/storage/email status separate from financial issuance. Document number prefix/type rendered by template, exact legal timing and numbering requirements pending official verification.

---

### 3.8 DB-08 Payments

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-08-F01 | PaymentID | T | R primary stable PAY-<order UUID> for one full payment |
| DB-08-F02 | OrderID | LK Orders | R one |
| DB-08-F03 | Amount | C | R exact full gross order total |
| DB-08-F04 | PaymentMethod | S | Simulated |
| DB-08-F05 | PaymentDate | D | R |
| DB-08-F06 | Status | S | Confirmed, Recovery required |
| DB-08-F07 | Reference | T | R synthetic operation/reference identity |

No real payment provider, partial payments, refunds or failed-payment business records. Rejected attempts are operational journal outcomes. Reciprocal FinancialDocuments.

---

### 3.9 DB-09 Tasks

| Field ID | Name | Type | Rule |
|---|---|---|---|
| DB-09-F01 | TaskID | T | R primary TASK-<UUID> stable operation-derived |
| DB-09-F02 | Title | T | R |
| DB-09-F03 | Description | L | R, sanitized |
| DB-09-F04 | Priority | S | Low, Medium, High |
| DB-09-F05 | Status | S | Open, In progress, Completed, Cancelled |
| DB-09-F06 | DueDate | D | O |
| DB-09-F07 | SourceReference | T | R typed reference e.g. LOW_STOCK:PRD-001:<episode UUID>, CUSTOMER_ESCALATION:<opaque event ID> |
| DB-09-F08 | Created | CT | RO |
| DB-09-F09 | AlertStatus | S | O Pending, Sent for low-stock tasks; blank otherwise; controller-only |

Approved SAL-10 episode rule (2026-11-29), with recovery-task completion approved 2026-12-05: every product, including first observation already at/below threshold, gets one task and one manager notification per episode. While still low, retain the marker even after owner completion/cancellation; do not recreate the task or alert. On verified recovery above threshold, complete only that episode’s matching Open/In progress task, then clear its product marker. Preserve terminal tasks, all history and AlertStatus. A subsequent low creates a distinct episode/task/notification. Marker/task mismatch or uncertain effects stop for manual reconciliation; no blind resend or unsafe unlock. Products.LowStockEpisodeID stores the triggering operation UUID while low, cleared on recovery above threshold. Tasks.SourceReference uses LOW_STOCK:<ProductID>:<episode UUID>; retain task history, unique episode reference, stable task ID generated deterministically per product and episode (UUIDv5 namespace cd64f1b8-e5d8-4b8a-9207-2c5750953d1b over canonical [low-stock-task, product ID, episode UUID]). Tasks.AlertStatus is Pending or Sent for low-stock tasks only; blank for others. These two fields preserve durable state without a tenth table or duplicate stock balance. All marker/task writes journaled under global lock; before any write compute exact plan from consistent pre-operation state and intended post-operation availability. Freeze complete immutable plan before first external mutation (§4 revised SQL; engine and workflow validation pending). Reset on cancellation/replenishment/adjustment when appropriate; payment normally keeps availability unchanged. First observation reconciliation also follows lock and plan. On marker/task mismatch stop, inspect history; no guessing or blind initialization.

---

## 4. Operational coordination schema and controller SQL (PostgreSQL 18)

Draft implementation for offline review. All function calls are individual parameterized statements in the native n8n Postgres Execute Query node, one input item per call; no transaction or session lock spans workflow nodes. Use default READ COMMITTED for acquire and the normal atomic statement transaction. Each function locks the relevant journal row before accessing/updating the durable lock row. The two-table design stores opaque references and a step ledger, not business data. Use trusted execution-generated UUID tokens; same operation ID plus canonical request SHA-256 and authenticated opaque principal scope; derive stable domain IDs deterministically before writes. Hashing/canonicalization and event UUID derivation to be specified in workflow design; do not use random request IDs on retry. Acquisition response must equal acquired before any business mutation. On unknown acquisition/completion response, do not reuse token or assume success; check journal/recovery evidence. On repeated terminal mutation reconstruct authorized result from result_ref (no cached PII); for read snapshots use fresh operation IDs, not terminal replay. All callers are deterministic restricted workflows, not agent tools. Recovery role separate; schema owner must not be a workflow login. Setup roles and TLS/provider prerequisites are pending; grants shown as commands to apply after provisioning. No SQL engine execution claimed.
```sql
-- One-time setup by a privileged, dedicated schema owner.
BEGIN;
CREATE SCHEMA erp_coord;
CREATE TABLE erp_coord.operation_journal (
  operation_id uuid PRIMARY KEY,
  operation_kind text NOT NULL,
  principal_scope text NOT NULL,
  request_fingerprint text NOT NULL CHECK (request_fingerprint ~ '^[0-9a-f]{64}$'),
  status text NOT NULL CHECK (status IN ('pending','running','succeeded','rejected','recovery_required')),
  expected_plan jsonb CHECK (expected_plan IS NULL OR jsonb_typeof(expected_plan)='array'),
  steps jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(steps) = 'object'),
  result_ref text,
  error_code text,
  recovery_history jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(recovery_history) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE erp_coord.transaction_locks (
  lock_key text PRIMARY KEY CHECK (lock_key = 'ERP_GLOBAL'),
  operation_id uuid NOT NULL REFERENCES erp_coord.operation_journal(operation_id),
  execution_token uuid NOT NULL UNIQUE,
  acquired_at timestamptz NOT NULL DEFAULT now()
);

-- Reserve request and acquire the durable global mutex in one statement transaction.
CREATE FUNCTION erp_coord.acquire(p_id uuid, p_kind text, p_scope text,
  p_hash text, p_token uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, erp_coord, pg_temp AS $$
DECLARE j erp_coord.operation_journal%ROWTYPE; got text; effective_at timestamptz;
BEGIN
  IF p_id IS NULL OR p_token IS NULL OR p_kind IS NULL OR p_scope IS NULL
    OR p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$'
    OR length(p_kind) NOT BETWEEN 1 AND 60 OR length(p_scope) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'INVALID_REQUEST';
  END IF;
  INSERT INTO erp_coord.operation_journal(operation_id,operation_kind,principal_scope,request_fingerprint,status)
    VALUES(p_id,p_kind,p_scope,p_hash,'pending') ON CONFLICT(operation_id) DO NOTHING;
  SELECT * INTO STRICT j FROM erp_coord.operation_journal WHERE operation_id=p_id FOR UPDATE;
  IF j.operation_kind<>p_kind OR j.principal_scope<>p_scope OR j.request_fingerprint<>p_hash THEN
    RETURN jsonb_build_object('status','conflict');
  END IF;
  IF j.status IN ('succeeded','rejected') THEN
    RETURN jsonb_build_object('status',j.status,'resultRef',j.result_ref,'errorCode',j.error_code);
  END IF;
  IF j.status <> 'pending' THEN
    RETURN jsonb_build_object('status',j.status);
  END IF;
  INSERT INTO erp_coord.transaction_locks(lock_key,operation_id,execution_token)
    VALUES('ERP_GLOBAL',p_id,p_token) ON CONFLICT(lock_key) DO NOTHING RETURNING lock_key,acquired_at INTO got,effective_at;
  IF got IS NULL THEN RETURN jsonb_build_object('status','busy'); END IF;
  UPDATE erp_coord.operation_journal SET status='running',updated_at=now() WHERE operation_id=p_id;
  RETURN jsonb_build_object('status','acquired','effectiveAt',effective_at);
END; $$;

-- Freeze a complete ordered plan before any side effect. Empty only for read-only snapshot.
CREATE FUNCTION erp_coord.freeze_plan(p_id uuid,p_token uuid,p_plan jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, erp_coord, pg_temp AS $$
DECLARE j erp_coord.operation_journal%ROWTYPE; item jsonb;
  seen text[] := ARRAY[]::text[]; s text;
BEGIN
  SELECT * INTO j FROM erp_coord.operation_journal WHERE operation_id=p_id FOR UPDATE;
  IF NOT FOUND OR j.status<>'running' OR NOT EXISTS
    (SELECT 1 FROM erp_coord.transaction_locks WHERE lock_key='ERP_GLOBAL'
      AND operation_id=p_id AND execution_token=p_token) THEN
    RAISE EXCEPTION 'NOT_LOCK_OWNER';
  END IF;
  IF p_plan IS NULL OR jsonb_typeof(p_plan) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'INVALID_PLAN';
  END IF;
  IF jsonb_array_length(p_plan)>64 OR
    (j.operation_kind='snapshot.read' AND jsonb_array_length(p_plan)<>0) OR
    (j.operation_kind<>'snapshot.read' AND jsonb_array_length(p_plan)=0) THEN
    RAISE EXCEPTION 'INVALID_PLAN_LENGTH';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_plan) LOOP
    IF jsonb_typeof(item) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'INVALID_PLAN_ITEM'; END IF;
    IF (item - ARRAY['step','ref','digest']) <> '{}'::jsonb
      OR jsonb_typeof(item->'step') IS DISTINCT FROM 'string'
      OR jsonb_typeof(item->'ref') IS DISTINCT FROM 'string'
      OR jsonb_typeof(item->'digest') IS DISTINCT FROM 'string'
      OR item->>'step' !~ '^[A-Z0-9_-]{1,80}$'
      OR item->>'ref' !~ '^[A-Za-z0-9._:-]{1,160}$'
      OR item->>'digest' !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'INVALID_PLAN_ITEM'; END IF;
    s := item->>'step';
    IF s=ANY(seen) THEN RAISE EXCEPTION 'DUPLICATE_PLAN_STEP'; END IF;
    seen := array_append(seen,s);
  END LOOP;
  IF j.expected_plan IS NOT NULL THEN
    IF j.expected_plan=p_plan THEN RETURN 'already_frozen'; END IF;
    RAISE EXCEPTION 'PLAN_IMMUTABLE';
  END IF;
  IF j.steps<>'{}'::jsonb THEN RAISE EXCEPTION 'STEP_BEFORE_PLAN'; END IF;
  UPDATE erp_coord.operation_journal SET expected_plan=p_plan,updated_at=now()
    WHERE operation_id=p_id;
  RETURN 'frozen';
END; $$;

-- Record a durable intent before calling a side-effecting provider. Confirm or mark
-- not_applied only after definitive evidence. On uncertainty call hold (or leave lock).
CREATE FUNCTION erp_coord.progress(p_id uuid, p_token uuid, p_action text,
  p_step text, p_ref text,p_digest text,p_evidence text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, erp_coord, pg_temp AS $$
DECLARE j erp_coord.operation_journal%ROWTYPE; old_state text; old_ref text; planned jsonb; planned_ord bigint;
BEGIN
  SELECT * INTO j FROM erp_coord.operation_journal WHERE operation_id=p_id FOR UPDATE;
  IF NOT FOUND OR j.status<>'running' OR NOT EXISTS
    (SELECT 1 FROM erp_coord.transaction_locks WHERE lock_key='ERP_GLOBAL'
     AND operation_id=p_id AND execution_token=p_token) THEN
    RAISE EXCEPTION 'NOT_LOCK_OWNER';
  END IF;
  IF p_action='hold' THEN
    UPDATE erp_coord.operation_journal SET status='recovery_required',updated_at=now(),
      error_code='UNCERTAIN_OUTCOME' WHERE operation_id=p_id;
    RETURN 'recovery_required';
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('intent','confirmed','not_applied')
    OR p_step IS NULL OR p_step !~ '^[A-Z0-9_-]{1,80}$'
    OR p_ref IS NULL OR p_ref !~ '^[A-Za-z0-9._:-]{1,160}$' THEN
    RAISE EXCEPTION 'INVALID_STEP';
  END IF;
  IF j.expected_plan IS NULL THEN RAISE EXCEPTION 'PLAN_REQUIRED'; END IF;
  SELECT x.value,x.ord INTO planned,planned_ord
    FROM jsonb_array_elements(j.expected_plan) WITH ORDINALITY AS x(value,ord)
    WHERE x.value->>'step'=p_step;
  IF NOT FOUND OR planned->>'ref' IS DISTINCT FROM p_ref
    OR planned->>'digest' IS DISTINCT FROM p_digest THEN
    RAISE EXCEPTION 'PLAN_STEP_MISMATCH';
  END IF;
  IF p_action='intent' AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(j.expected_plan) WITH ORDINALITY AS x(value,ord)
    WHERE x.ord<planned_ord AND
      (j.steps->(x.value->>'step')->>'state') IS DISTINCT FROM 'confirmed'
  ) THEN RAISE EXCEPTION 'STEP_OUT_OF_ORDER'; END IF;
  IF (p_action='intent' AND p_evidence IS NOT NULL) OR
    (p_action IN ('confirmed','not_applied') AND
      (p_evidence IS NULL OR p_evidence !~ '^[A-Za-z0-9._:-]{1,160}$')) THEN
    RAISE EXCEPTION 'INVALID_EVIDENCE';
  END IF;
  old_state := j.steps -> p_step ->> 'state';
  old_ref := j.steps -> p_step ->> 'ref';
  IF old_state IS NOT NULL AND old_ref<>p_ref THEN RAISE EXCEPTION 'STEP_REFERENCE_CONFLICT'; END IF;
  IF old_state=p_action THEN
    IF (j.steps->p_step->>'evidence') IS DISTINCT FROM p_evidence THEN
      RAISE EXCEPTION 'EVIDENCE_CONFLICT';
    END IF;
    RETURN 'already_recorded';
  END IF;
  IF p_action='intent' THEN
    IF (old_state IS NOT NULL AND old_state<>'not_applied') OR EXISTS
       (SELECT 1 FROM jsonb_each(j.steps) x WHERE x.value->>'state'='intent') THEN
      RAISE EXCEPTION 'UNRESOLVED_OR_DUPLICATE_STEP';
    END IF;
  ELSIF old_state IS DISTINCT FROM 'intent' THEN RAISE EXCEPTION 'INTENT_REQUIRED';
  END IF;
  UPDATE erp_coord.operation_journal
    SET steps=jsonb_set(steps,ARRAY[p_step],jsonb_build_object('state',p_action,'ref',p_ref,'digest',p_digest,'evidence',p_evidence)),
        updated_at=now() WHERE operation_id=p_id;
  RETURN 'recorded';
END; $$;

-- The deterministic caller must check its complete expected step set and all business
-- invariants before this call; journal cannot independently inspect Airtable.
CREATE FUNCTION erp_coord.finish(p_id uuid,p_token uuid,p_outcome text,
  p_result_ref text,p_error text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, erp_coord, pg_temp AS $$
DECLARE j erp_coord.operation_journal%ROWTYPE;
BEGIN
  SELECT * INTO j FROM erp_coord.operation_journal WHERE operation_id=p_id FOR UPDATE;
  IF NOT FOUND OR j.status<>'running' OR NOT EXISTS
    (SELECT 1 FROM erp_coord.transaction_locks WHERE lock_key='ERP_GLOBAL'
     AND operation_id=p_id AND execution_token=p_token) THEN
    RAISE EXCEPTION 'NOT_LOCK_OWNER';
  END IF;
  IF p_outcome IS NULL OR p_outcome NOT IN ('succeeded','rejected')
    OR EXISTS (SELECT 1 FROM jsonb_each(j.steps) x WHERE x.value->>'state'='intent')
    OR (p_outcome='succeeded' AND EXISTS
      (SELECT 1 FROM jsonb_each(j.steps) x WHERE x.value->>'state'<>'confirmed'))
    OR (p_outcome='rejected' AND EXISTS
      (SELECT 1 FROM jsonb_each(j.steps) x WHERE x.value->>'state'='confirmed')) THEN
    RAISE EXCEPTION 'UNRESOLVED_EFFECTS';
  END IF;
  IF p_outcome='succeeded' THEN
    IF j.expected_plan IS NULL THEN RAISE EXCEPTION 'PLAN_REQUIRED'; END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(j.steps))<>jsonb_array_length(j.expected_plan)
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(j.expected_plan) AS x(value)
        WHERE (j.steps->(x.value->>'step')->>'state') IS DISTINCT FROM 'confirmed'
          OR (j.steps->(x.value->>'step')->>'ref') IS DISTINCT FROM (x.value->>'ref')
          OR (j.steps->(x.value->>'step')->>'digest') IS DISTINCT FROM (x.value->>'digest')
          OR (j.steps->(x.value->>'step')->>'evidence') IS NULL
      ) THEN RAISE EXCEPTION 'INCOMPLETE_PLAN'; END IF;
  END IF;
  IF p_result_ref IS NOT NULL AND p_result_ref !~ '^[A-Za-z0-9._:-]{1,160}$' THEN
    RAISE EXCEPTION 'INVALID_RESULT_REF';
  END IF;
  IF p_error IS NOT NULL AND p_error !~ '^[A-Z0-9_-]{1,80}$' THEN RAISE EXCEPTION 'INVALID_ERROR_CODE'; END IF;
  UPDATE erp_coord.operation_journal SET status=p_outcome,result_ref=p_result_ref,
    error_code=p_error,updated_at=now() WHERE operation_id=p_id;
  DELETE FROM erp_coord.transaction_locks WHERE lock_key='ERP_GLOBAL'
    AND operation_id=p_id AND execution_token=p_token;
  IF NOT FOUND THEN RAISE EXCEPTION 'LOCK_LOST'; END IF;
  RETURN p_outcome;
END; $$;

-- Recovery-only transfer; operator MUST establish old execution and outstanding
-- provider calls cannot still mutate data. Evidence reference is not proof by itself.
CREATE FUNCTION erp_coord.recover(p_id uuid,p_old uuid,p_new uuid,p_evidence text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, erp_coord, pg_temp AS $$
DECLARE j erp_coord.operation_journal%ROWTYPE;
BEGIN
  IF p_new IS NULL OR p_old IS NULL OR p_new=p_old OR p_evidence IS NULL
    OR p_evidence !~ '^[A-Za-z0-9._:-]{1,160}$' THEN RAISE EXCEPTION 'INVALID_RECOVERY'; END IF;
  SELECT * INTO j FROM erp_coord.operation_journal WHERE operation_id=p_id FOR UPDATE;
  IF NOT FOUND OR j.status NOT IN ('running','recovery_required') THEN RAISE EXCEPTION 'NOT_RECOVERABLE'; END IF;
  UPDATE erp_coord.transaction_locks SET execution_token=p_new
    WHERE lock_key='ERP_GLOBAL' AND operation_id=p_id AND execution_token=p_old;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_LOCK_OWNER'; END IF;
  UPDATE erp_coord.operation_journal SET status='running',updated_at=now(),
    recovery_history=recovery_history || jsonb_build_array(jsonb_build_object('evidence',p_evidence,'at',now())),
    error_code=NULL WHERE operation_id=p_id;
  RETURN 'transferred';
END; $$;

REVOKE ALL ON SCHEMA erp_coord FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA erp_coord FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA erp_coord FROM PUBLIC;
-- Provision non-owner group roles erp_coord_runtime and erp_coord_recovery separately
-- (managed-provider privileges to confirm). Grant only:
-- GRANT USAGE ON SCHEMA erp_coord TO erp_coord_runtime,erp_coord_recovery;
-- GRANT EXECUTE ON FUNCTION erp_coord.acquire(uuid,text,text,text,uuid),
-- erp_coord.freeze_plan(uuid,uuid,jsonb),
-- erp_coord.progress(uuid,uuid,text,text,text,text,text),erp_coord.finish(uuid,uuid,text,text,text)
-- TO erp_coord_runtime;
-- GRANT SELECT ON erp_coord.operation_journal,erp_coord.transaction_locks TO erp_coord_recovery;
-- GRANT EXECUTE ON FUNCTION erp_coord.recover(uuid,uuid,uuid,text),
-- erp_coord.progress(uuid,uuid,text,text,text,text,text),
-- erp_coord.finish(uuid,uuid,text,text,text) TO erp_coord_recovery;
-- Recovery role gets no acquire/freeze_plan or direct table write privileges.
-- No live role or permission change is performed by this design template.
-- Runtime role has no direct table access, schema CREATE, recovery or DELETE rights.
COMMIT;
```

Node contract (revised): SELECT erp_coord.acquire($1::uuid,$2::text,$3::text,$4::text,$5::uuid) AS result; SELECT erp_coord.freeze_plan($1::uuid,$2::uuid,$3::jsonb) AS result; SELECT erp_coord.progress($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::text,$7::text) AS result; SELECT erp_coord.finish($1::uuid,$2::uuid,$3::text,$4::text,$5::text) AS result. Use native query parameters, never SQL interpolation. freeze_plan gets JSON.stringify(plan) as a single third bound value, progress binds action, step, ref, digest, evidence; hold ignores remaining values, intent evidence null, confirmed/not_applied require opaque evidence. Exact driver array/null/JSON serialization pending version validation.

The immutable expected-step plan is now part of the proposed controller implementation, not a new business table. Each entry is {step, ref, digest}; ordered array, max 64 entries, unique step codes, opaque stable reference, v2 SHA-256 of canonical {contextDigest,effect}, where contextDigest hashes exact retained-original bytes and effect contains normalized intended business IDs and exact values, not unknown provider record IDs. Legacy raw semantic hashes remain internal validators only. Before first external mutation, acquire lock, read consistent snapshot, compute all required steps and exact intended effects, compare plan names/order to deterministic required-step logic, then call freeze_plan. For links to rows not yet created, hash semantic business IDs, resolve actual rec IDs after confirmed unique lookup and verify the linkage; do not hash unknown provider IDs. Choose document numbers, financial amounts and effective timestamps before freezing, not after a partial write. Acquire returns effectiveAt from the durable lock's initial acquired_at; recovery preserves it. Pre-generate Drive IDs before freezing; actual message IDs are evidence, not planned identity. Plan stores no raw payloads, customer details, prices or financial amounts; digest is pseudonymous, not anonymization. A hash verifies reconstructed values but cannot reconstruct them: retain the authorized original validated request and necessary business snapshot/evidence in appropriate restricted business records or owner-controlled recovery material; if they cannot be recovered and matched, retain lock and escalate. The shared RC-01 design now specifies exact reconstruction/evidence rules;the manual Phase 1 storage design has been selected;caller adoption is prepared in eleven inactive effect-family candidates and verified locally; actual provider quiescence and SQL engine/runtime remain unverified. Do not treat this as deployed. No automatic compensation or unsafe retry.

Normal path: acquire → freeze_plan → progress intent (step/ref/digest) → provider effect and authoritative verification → progress confirmed (same identity + opaque evidence reference) → next step → verify business invariants → finish. The SQL rejects missing/extra steps, wrong digest/ref, out-of-order intent, unconfirmed effects, and an unfrozen success, with one exception for explicit pre-effect rejection. Read-only snapshot freezes [] before success. A known no-effect rejected operation can finish rejected without a plan; no confirmed or unresolved effects. On retry, already_recorded is not authorization to call provider; already_frozen is only acceptable during verified recovery inspection, not a blind restart. Record not_applied only after definitive evidence and quiescence, then retry same intended digest/reference. Unknown response: retain lock; a recovery-only operator proves previous execution/provider quiescence before token transfer, reads original frozen plan and steps, verifies missing evidence and compares reconstructed digests. No elapsed-time takeover. No raw evidence payload in journal; store opaque evidence locator and verify actual evidence independently. SQL does not itself establish the correct business plan, valid evidence, provider side effect or external authorization; trusted callers still must verify them.

---

## 5. Business lifecycle and recovery rules (proposed)

| Entity | Permitted transitions | Guard / effect |
|---|---|---|
| Order | Preparing → Reserved; Preparing → Recovery required; Reserved → Paid or Cancelled; Recovery required → verified intended state only | Controller lock; all lines and invoice metadata verified before Reserved; exact full payment and sale movements before Paid. Cancel only unpaid, release reservation by status. Paid/Cancelled terminal; no automatic expiry in approved Phase 1 (P2-04). |
| Lead | New → Contacted (confirmed send); Contacted → Interested / Not interested / Follow-up required / Unsubscribed; Follow-up required → No response / Interested / Not interested / Unsubscribed; Interested → Converted (owner approval); any eligible status → Unsubscribed | Consent false prevents sends; late valid replies may change No response/Not interested to Interested only after validated new evidence. Unsubscribe always removes eligibility; link to customer retained; no automatic re-subscribe. FollowUpCount max 1; converted cohort derived from retained CustomerID, not solely current status. |
| Payment | Absent → Confirmed or Recovery required; Recovery required → Confirmed only with reconciliation | Full amount, one stable PaymentID per order; never delete confirmed records. Failed validation is journal rejection, not payment. |
| Document | Pending render → Stored → Sent; Pending render/Stored → Delivery failed (definitive failure) or Recovery required (uncertain); Delivery failed → retry corresponding stage after verified no effect; Recovery required → verified state only | One immutable number per series/type, stable document ID. Delivery state does not change financial issuance. Retain file ID/reference even when delivery fails. |
| Product | Active ↔ Inactive (owner) | No order with inactive product; history and existing reservations preserved; stock derived from movements. |
| Task | Open ↔ In progress; either → Completed or Cancelled | Owner updates task; open/in-progress low-stock task unique by source reference. Approved episode rule; matching open task completion on verified stock recovery is approved; marker persists after manual closure while low. |

Manual owner cancellation/no automatic expiry is approved. The low-stock episode policy is approved; marker, closure and delivery contracts are prepared; actual setup remains to verify. P2-01 automated recovery and P2-02 advanced concurrent processing are approved deferrals; the persistent lock, journal, serialized access and authorized manual fail-closed recovery remain mandatory. See Solution_Architecture.md §6 for residual risks and verification implications. At recovery: no report reads while the global lock is held; identify precise affected stable IDs, prove original execution and outstanding provider calls are quiescent, inspect recorded intent/result and all matching Airtable records. Resolve exact matches as confirmed; absent record is not proof that a timed-out request will not apply later. Mark not_applied only with definitive evidence and safe quiescence; retry only the missing step with same stable business key; otherwise retain lock and escalate. For rejected operations with confirmed partial writes, the generic finish function intentionally blocks terminal rejection; Phase 1 forward reconciliation is preferred, and any compensation needs explicit case-specific owner approval and verified recovery contract before release. No automatic compensation or force unlock. A required case that cannot be safely reconciled is a blocking design/runtime limitation, not a passing test.

| Operation | Journal steps and reconciliation (stable references) |
|---|---|
| Create order | ORDER_HEADER, ITEM_<product>, INVOICE, ORDER_RESERVED; compare customer, items, captured prices, totals, number and state; no duplicate records |
| Confirm payment | PAYMENT, SALE_<product>, TAX_INVOICE, RECEIPT, ORDER_PAID; check exact full payment, sale quantities, doc series and Paid state; no new payment on replay |
| Cancel order | ORDER_CANCELLED; only Reserved and no successful payment; validate available stock after transition |
| Replenish/adjust | MOVEMENT_<product>, LOW_STOCK_TASK if applicable; validate quantity, reason, physical >= reservations; stable movement ID |
| Lead conversion | CUSTOMER (if new), LEAD_CONVERTED; verify exact customer linkage and owner approval |
| Send sales email | SEND_INITIAL or SEND_FOLLOWUP, LEAD_STATE; consent check under lock immediately before provider call, record message ID after success; uncertain send blocks further protected operations pending owner reconciliation |
| Reply/unsubscribe | LEAD_STATE; deduplicate provider event identity, unsubscribe overrides follow-up eligibility |
| Store document | Generate Drive ID before external create and record it as intent reference; retry same ID for non-Workspace HTML file; HTTP 409 requires GET and content/metadata verification. Then update DOCUMENT_STORED. No conversion to Workspace format in this mechanism. |
| Send document/notification | SEND_DOCUMENT / SEND_ALERT then metadata update; render outside lock, revalidate before send, reconcile uncertain sends by actual provider evidence. No automatic resend on timeout. |

For simplicity Phase 1 holds the global lock during protected mutations and final send/record sequences, not while preparing AI text, rendering or waiting for owner input. This sacrifices availability on uncertain external operations and is proportionate only for the small single-owner setting. Drive upload retry with pre-generated IDs is supported by the official Drive API; SMTP/Gmail or Telegram exactly-once delivery is not established. Do not create a second financial document number to retry delivery.

---

### 5.1 Accepted manual recovery design and current-candidate boundary

Current sales v0.3 freezes SEND_INITIAL/SEND_FOLLOWUP then LEAD_STATE, after original preparation outside the business plan. The old STORE_ORIGINAL three-step candidate is superseded; partial v1 journal operations keep their original archived hashes/procedure. RC-01 in Workflow §25 binds each semantic effect to exact original bytes, verifies private readback before business intent, and preserves the same SQL {step,ref,digest} ordered shape. No table, SQL body, constraint or signature changed.

In v2, no business/communication intent may begin before verified retained-original readback. A failed preparation or later consent withdrawal permits rejection only after independently proved quiescence and no unresolved/confirmed business steps. Otherwise hold. Confirmed business effects cannot be erased by a rejection. The five existing SQL function bodies/constraints remain unchanged; only the separate recovery-role grant template above is corrected to permit progress and finish as well as recover. Actual SQL role/engine behavior is unrun.

Phase 1 recovery is manual. Private originals use the existing owner-only Drive integration. The owner/operator must reconcile outstanding receipts and journal outcomes before a new mutation; automatic forgotten-request discovery and autonomous recovery remain conceptual Phase 2 P2-01, unimplemented and unverified. Unknown provider effects may keep the lock held indefinitely. No live setup, deployment, provider call or automatic retry is authorized. prepared implementation is now authorized and completed in the current candidates/client; no future feature, live setup or autonomous worker is authorized.

For early crashes without a frozen plan/original, only a positively proved pre-effect abandonment is allowed; do not construct a replacement plan under recovery. Missing/contradictory evidence or unprovable provider quiescence keeps the lock. There is no automatic expiry, compensation or retry. P2-01/02/04 approvals and P2-03's unapproved status remain unchanged.

---

## 6. Synthetic seed and expected calculations

| ProductID | Name / model | UnitCost | SellingPrice | ReorderLevel |
|---|---|---:|---:|---:|
| PRD-001 | Monitor / 24-inch Full HD | 350.00 | 599.00 | 10 |
| PRD-002 | Keyboard / wired USB | 45.00 | 89.00 | 10 |
| PRD-003 | Mouse / wireless optical | 35.00 | 69.00 | 10 |

All Active. Initial movements INIT-PRD-001/002/003 each +100 with matching product links and no OrderItemID. Seed all tables except Products/InventoryMovements empty; populate scenario fixtures via validated operations. Example synthetic customer Example Customer, customer@example.invalid, never deliver email to live recipients. Example order one monitor, two keyboards: subtotal 777.00; at 18% VAT 139.86; total 916.86; captured cost 440.00; gross profit 337.00 (net excl VAT). After Reserved: physical 100/100/100 and available 99/98/100. After Paid: physical and available 99/98/100, one payment 916.86, one sale movement per item, payment request/tax invoice/receipt each linked to order. Expected logical scenario only, not observed execution. Revenue recognized Paid orders excl VAT, never sum multiple document types.

---

## 7. Verification and acceptance status

Sources checked 2026-11-29: Airtable field types https://support.airtable.com/articles/4808831313-supported-field-types-in-airtable-overview ; field configuration/default behavior https://support.airtable.com/articles/2361876459-Field-type-overview ; native links/backlinks https://support.airtable.com/articles/3370222027-Linking-records-in-Airtable ; API paging and limits https://support.airtable.com/articles/7735693959-managing-api-call-limits-in-airtable ; PostgreSQL 18 INSERT and transaction isolation https://www.postgresql.org/docs/18/sql-insert.html and https://www.postgresql.org/docs/18/transaction-iso.html . Confirm exact per-field creation settings, API serialization, single-link behavior, primary-field limitations and provider constraints before configuration. No environment generated IDs claimed. PostgreSQL function design cross-checked against version 18 INSERT, locking, function and PL/pgSQL control syntax: https://www.postgresql.org/docs/18/sql-insert.html ; https://www.postgresql.org/docs/18/explicit-locking.html ; https://www.postgresql.org/docs/18/sql-createfunction.html ; https://www.postgresql.org/docs/18/plpgsql-control-structures.html . Native n8n parameterized Execute Query: https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.postgres/ . Drive pre-generated IDs: https://developers.google.com/workspace/drive/api/guides/create-file and https://developers.google.com/workspace/drive/api/reference/rest/v3/files/generateIds . Source check date 2026-11-29. Revised five-function SQL has not been executed or independently parsed. Source review: https://www.postgresql.org/docs/18/functions-json.html ; https://www.postgresql.org/docs/18/queries-table-expressions.html (ordinality); https://www.postgresql.org/docs/18/sql-createfunction.html (privilege/search_path); https://www.postgresql.org/docs/18/plpgsql-control-structures.html (loops and transaction failure). Accessed 2026-11-29.

Actual offline abstract model (2026-11-29): 7/7 model cases passed: competing acquisition orders, duplicate request/fingerprint/principal, wrong owner, unresolved intent/terminal guards, crash and controlled ownership transfer, same-reference retry only after proven non-effect, integer-agorot sample. This verifies the modeled protocol, not PostgreSQL functions or provider calls. The v0.2 upload had SQL delimiter and regex-anchor formatting corruption; corrected in this complete v0.3 revision and requires readback verification. Static design review: approved nine tables and logical fields represented, native relationships and captured values retained; operational tables limited to approved purpose. Additional proposed statuses support recovery only. Check reciprocal ProductInterest and cardinalities, safe currency limits, request fingerprint normalization, DDL constraints, function behavior and operation-specific keys before technical approval. Functional/logical checks to implement: seed idempotency, invalid quantities, oversell, duplicate payment, wrong owner lock release, unknown write, cancellation, numbering, stock adjustment, consent and follow-up, task deduplication, private data access and KPI consistency. Design expected values stated; actual local evidence and bidirectional test mappings are retained in Test_and_Verification.xlsx. Runtime validation remains outstanding. No technical gate passed.

---

## 8. Current preparation and verification boundary

Current workflow versions, prepared behavior and exact configuration are listed in [Workflow design](Workflow_Design.md).

Verification records and their methods, versions and limitations are maintained in the testing workbook and accompanying evidence.

The current package is assembled and reviewed. The owner accepted the existing application screenshots and documented the absent Airtable/Telegram/Gmail/Drive views as final presentation limitations. Owner release approval remains pending. ISS-002 retains SQL setup prerequisites, ISS-003 the accepted manual-recovery hold, and ISS-004 academic/legal acceptance. Manual Phase 1 remains approved; P2-01/02/04 are conceptual and unimplemented, and P2-03 remains unapproved.

The nine business-table fields and the five SQL function bodies/two operational-table DDL are byte-identical to v0.11. Existing Tasks supports the durable review record (LEAD_REPLY:<UUID>) without a new field. Review descriptions contain locators/reasons only; exact bounded message originals remain owner-only private recovery material. LOW_STOCK sources/markers and Pending/Sent remain separate from task completion. Source/step handling is defined once in Workflow §29.

---


Workflow_Design.md §1/29 and Recovery_Release_Inventory_v0.3.json identify current native/helper hashes and the 17-workflow release. Earlier Consolidation, Phase1_Recovery and Owner_Mutations evidence remains historical with its original versions/outcomes; do not rewrite or recount it. Current n8n pack v0.6 has 17 canvases and 263 matching node panels. Current shared helpers use Recovery_Contract/Adapters/Manual_Recovery/Transaction_Planner v0.2 plus Stock_Alerts v0.1. Manual_Recovery_Provisioning_v0.1.sql and Recovery_Boundary_v0.1.js are retained unchanged.


---

## 9. React migration impact

All nine business tables, operational SQL definitions, relationships, field types, constraints and seed data are unchanged. The presentation migration changes no database authority or native provider behavior. Existing schema/controller evidence is retained; no database setup or SQL execution was performed.


---

## Presentation correction, 6 December 2026

The current n8n visual pack is v0.6. All17 canvases and263 node panels use plain configuration views without repeated presentation warnings. Exact workflow/node/configuration source is unchanged. Detailed methodology and execution limits remain in the testing records. The existing nine web application screenshots are accepted for the demonstration; no additional owner screenshot walkthrough is required. See Presentation_Cleanup_Verification_v0.1.json.
