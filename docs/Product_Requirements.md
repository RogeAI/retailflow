# RetailFlow – Product requirements

| Document control | Value |
|---|---|
| Version | 1.6 |
| Date | 2026-12-06 |
| Status | Approved product scope; bounded corrections prepared; final release review pending |
| Project | AI-ERP for an Israeli computer accessories retailer |
| Delivery approach | prepared implementation, with explicit offline verification and simulated demonstrations |

## 1. Business purpose and scope

The product integrates a small retailer's sales, customer service, inventory, finance and management reporting into one coherent ERP. It is designed for a fictional Israeli online retailer serving private consumers (B2C), operating one location and one warehouse, with ILS currency and synthetic data. The complete agreed product is the delivery target; there is no separate MVP. The owner operates an internal application and receives manager notifications; customers use a dedicated Telegram service bot and consent-based email communication.

| ID | Business requirement |
|---|---|
| BR-01 | Manage customers, leads, orders and stock for the three-product business in one authoritative data source. |
| BR-02 | Automate sales communication and follow-up with consent and controlled customer conversion. |
| BR-03 | Process valid orders, payments, inventory and educational financial documents consistently. |
| BR-04 | Provide grounded customer assistance, accurate product availability and escalation. |
| BR-05 | Provide actionable business intelligence and daily reporting to the authorized owner. |
| BR-06 | Provide an integrated internal management interface for business operations and insights. |
| BR-07 | Deliver a coherent, reproducible and verifiable technical solution with proportional complexity. |

The business lifecycle is lead → consent-based communication → customer conversion → order and stock reservation → simulated full payment → stock commitment and financial documents → dashboard and manager insights. Existing customers may place orders without lead conversion. Exclusions: public storefront, payment gateway, shipping-provider integration, bulk marketing or scraping, procurement and suppliers, payroll, accounting ledger/tax filing, bank reconciliation, partial or installment payments, discounts, automated refunds/credit notes, multiple warehouses/currencies/product variants, enterprise role hierarchy and autonomous financial decision-making. Stock replenishment is managed as inventory movements.

---

## 2. Architecture constraints and logical components

| ID | Approved architecture decision |
|---|---|
| ARCH-01 | Centralize deterministic business rules and processing in n8n Cloud. |
| ARCH-02 | Use one Airtable base as the authoritative business database. |
| ARCH-03 | Use React + TypeScript for the management interface and a same-origin Python API adapter. Keep deterministic live business authority in n8n. |
| ARCH-04 | Route application reads and writes through one authenticated n8n gateway. |
| ARCH-05 | Provide three specialized agents: Sales, Customer Service and Business Manager, using OpenAI models; no extra application agent. |
| ARCH-06 | Prefer native n8n functionality when equally suitable; use custom code only where necessary. |
| ARCH-07 | Include essential validation, error handling and logging. |
| ARCH-08 | Use deterministic transaction processing and KPI calculations, not AI-generated financial arithmetic or stock values. |
| ARCH-09 | Authenticate owner interfaces, enforce authorization and protect credentials server-side. |

External interfaces: separate Telegram customer/manager bots, Gmail for sales/customer correspondence, Google Drive for documents, OpenAI API for model inference/embeddings. Use n8n Simple Vector Store for temporary indexing of public policies only. Design for real implementation; no live target-platform deployment, imports or executions are represented as completed. Exact versions, node choices, models, API schemas, hosting and account/plan prerequisites belong to technical design.

---

### 2.1 Transaction coordination

ADR-001 approved: retain n8n Cloud and Airtable as the sole authoritative business database; use PostgreSQL for operational transaction locking and request journaling only. Detailed schema, hosting, lock ownership, idempotency and recovery contracts remain subject to technical design and verification. No production or runtime capability has been established.

---

## 3. Logical data model

| ID | Table | Logical fields (not final physical schema) |
|---|---|---|
| DB-01 | Customers | CustomerID, Name, Email, Phone, Address, Created |
| DB-02 | Leads | LeadID, Name, Email, Company (applicability to B2C to resolve), Status, LastContact, NextFollowUp, CustomerID, Created, MarketingConsent, ConsentDate, ConsentSource, ProductInterest, FollowUpCount, EmailThreadID, LastProcessedMessageID |
| DB-03 | Products | ProductID, Name, Category, Model, Description, UnitCost, SellingPrice, ReorderLevel, Status |
| DB-04 | Orders | OrderID, CustomerID, OrderDate, Status, Subtotal, VATRate, VATAmount, Total |
| DB-05 | OrderItems | OrderItemID, OrderID, ProductID, Quantity, UnitPrice, UnitCost, LineTotal |
| DB-06 | InventoryMovements | MovementID, ProductID, OrderItemID, MovementType, QuantityChange, Date, Reason |
| DB-07 | FinancialDocuments | DocumentID, DocumentNumber, DocumentType, OrderID, PaymentID, IssueDate, Amount, VATAmount, Total, Status, DocumentURL |
| DB-08 | Payments | PaymentID, OrderID, Amount, PaymentMethod, PaymentDate, Status, Reference |
| DB-09 | Tasks | TaskID, Title, Description, Priority, Status, DueDate, SourceReference, Created |

Use native linked records and controlled status values. Customers have orders; orders have items, financial documents and payments; items refer to products; inventory movements refer to products and relevant order items; converted leads refer to customers. One successful full payment per order. Historical unit prices and costs are captured in transaction records. Initial stock and subsequent movements are the physical-stock basis; active unpaid reservations determine available stock. No separate competing inventory source. Final relationship cardinalities, field types, precision, status transitions, validation, uniqueness, operational identifiers and recovery controls require design and verification.

| Product ID | Product/model | Unit cost excl. VAT (ILS) | Price excl. VAT (ILS) | Initial stock | Reorder threshold |
|---|---|---:|---:|---:|---:|
| PRD-001 | Monitor, 24-inch Full HD | 350 | 599 | 100 | 10 |
| PRD-002 | Keyboard, wired USB | 45 | 89 | 100 | 10 |
| PRD-003 | Mouse, wireless optical | 35 | 69 | 100 | 10 |

All three products active. All values synthetic. Specifications beyond the approved models require synthetic catalogue definition.

---

## 4. Financial automation

| ID | Parent | Functional requirement |
|---|---|---|
| FIN-01 | BR-03 | Calculate validated order totals from quantities and captured unit prices. |
| FIN-02 | BR-03 | Calculate VAT using the applicable configured rate and defined rounding. |
| FIN-03 | BR-03 | Generate an invoice/payment request for a valid order. |
| FIN-04 | BR-03 | Generate an educational tax invoice following confirmed simulated payment in the defined lifecycle. |
| FIN-05 | BR-03 | Record and validate one successful full payment per order; prevent duplicate processing. |
| FIN-06 | BR-03 | Generate a receipt only after payment confirmation. |
| FIN-07 | BR-03 | Store generated financial documents in Google Drive and retain links and status. |
| FIN-08 | BR-03 | Deliver financial documents through email, with controlled failure handling. |
| FIN-09 | BR-03 | Track active unpaid orders and outstanding amounts. |
| FIN-10 | BR-03, BR-05 | Calculate revenue and gross profit deterministically from completed sales and historical costs. |

| Rule | Requirement |
|---|---|
| BR-FIN-01 | All transactions use ILS. |
| BR-FIN-02 | Standard VAT baseline 18%; verify official rate applicable to the scenario before finalization. |
| BR-FIN-03 | Round monetary amounts to two decimals; define precise rounding policy in design. |
| BR-FIN-04 | One successful full simulated payment per order. |
| BR-FIN-05 | No receipt without confirmed payment. |
| BR-FIN-06 | Unique sequential numbers within each financial document series. |
| BR-FIN-07 | Preserve historical prices and costs. |
| BR-FIN-08 | Prevent duplicate financial processing. |
| BR-FIN-09 | Reject invalid financial transactions and log failures. |
| BR-FIN-10 | AI agents cannot independently modify financial records. |

Order validation and reservation precede payment request. Confirm payment and commit reserved stock; generate tax invoice and receipt, store and email documents, update indicators. Reusable Hebrew RTL HTML templates; clearly mark educational examples, not certified tax documents. Automatic PDF optional only if straightforward. No claim of production legal or tax compliance. Verify applicable official tax rules, timing, numbering and safe recovery before final technical approval.

---

## 5. Sales and inventory automation

| ID | Parent | Functional requirement |
|---|---|---|
| SAL-01 | BR-01, BR-02 | Register leads via the management application. |
| SAL-02 | BR-02 | Detect duplicate leads deterministically. |
| SAL-03 | BR-02 | Prepare personalized sales messages and send only with valid marketing consent. |
| SAL-04 | BR-02 | Monitor and correlate email replies with leads. |
| SAL-05 | BR-02 | Classify replies using AI; validate permitted status transitions before update. |
| SAL-06 | BR-02 | Send at most one automated follow-up after three days without reply, subject to consent and eligibility; then close or review manually. |
| SAL-07 | BR-01, BR-02 | Convert interested leads into customers only after owner confirmation. |
| SAL-08 | BR-01, BR-03 | Create valid orders with selected products and quantities; coordinate financial processing. |
| SAL-09 | BR-01, BR-03 | Check stock, reserve at order creation, commit stock on payment, release unpaid cancellations, record replenishment/adjustments. Reject insufficient quantity. |
| SAL-10 | BR-01, BR-05 | Create low-stock task and notify the manager when available stock is at or below the product threshold; avoid duplicate alerts. |

Lead lifecycle: New → Contacted → Interested → Converted. Alternative outcomes: Follow-up required, Not interested, No response, Unsubscribed. Unsubscribe stops further marketing regardless of status; retain consent date/source and relevant thread/message identifiers. AI personalizes, interprets and summarizes; deterministic processing controls consent, duplicate detection, sending and status updates. Sales/follow-up schedule every three hours; reply processing every 30 minutes. Synthetic contacts and messages only. Verify applicable marketing consent requirements and safe email handling. No scraped leads or bulk campaigns.

Inventory movements start at +100 for each product. Available = physical stock minus active reservations. Reservation derived from eligible unpaid orders, not a new table. Owner can replenish and make reasoned adjustments; stock must not be oversold. Phase 1 approved: unpaid reservations persist until full payment or authorized owner cancellation; no automatic reservation expiry (P2-04). Transition guards and manual recovery are specified in Workflow design; actual concurrency/provider/SQL behavior remains unrun.

Approved SAL-10 episode rule (2026-11-29), with recovery-task completion approved 2026-12-05: every product, including first observation already at/below threshold, gets one task and one manager notification per episode. While still low, retain the marker even after owner completion/cancellation; do not recreate the task or alert. On verified recovery above threshold, complete only that episode’s matching Open/In progress task, then clear its product marker. Preserve terminal tasks, all history and AlertStatus. A subsequent low creates a distinct episode/task/notification. Marker/task mismatch or uncertain effects stop for manual reconciliation; no blind resend or unsafe unlock.

---

## 6. Customer service agent

| ID | Parent | Functional requirement |
|---|---|---|
| CS-01 | BR-04 | Receive and answer customer Telegram messages. |
| CS-02 | BR-04 | Provide accurate product details and comparisons from Airtable. |
| CS-03 | BR-04 | Return current customer prices including VAT, calculated deterministically. |
| CS-04 | BR-04 | Retrieve current available stock from authoritative records. |
| CS-05 | BR-04 | Answer policy questions grounded in RAG retrieval. |
| CS-06 | BR-04 | Recommend suitable products from the actual catalogue. |
| CS-07 | BR-04, BR-05 | Escalate unresolved enquiries through a validated task and manager notification. |
| CS-08 | BR-04 | Answer in Hebrew or English according to the enquiry. |

Use public synthetic policy knowledge only: business hours, shipping, returns/exchanges, warranty and payment methods. Maintain an authoritative policy document and a manual indexing/rebuild workflow. Temporary Simple Vector Store is a deliberate educational design constraint; handle unavailable knowledge without guessing and document persistence/access limitations. Product facts, prices and stock are direct Airtable lookups, not stale RAG content. Agent cannot create orders, track personal orders without verified identity, access other customers' personal data or internal finances, change stock/prices, grant discounts/refunds or invent policies. Validate message, tool inputs and escalation; decline or safely escalate unsupported requests.

---

## 7. Business manager agent

| ID | Parent | Functional requirement |
|---|---|---|
| MGR-01 | BR-05 | Analyze sales and revenue by reporting period. |
| MGR-02 | BR-05 | Report gross profit and gross margin. |
| MGR-03 | BR-05 | Report inventory availability and low-stock products. |
| MGR-04 | BR-05 | Report product sales performance. |
| MGR-05 | BR-05 | Report outstanding payments and unpaid orders. |
| MGR-06 | BR-05 | Report lead status and conversion. |
| MGR-07 | BR-05 | Report open tasks and alerts. |
| MGR-08 | BR-05 | Send an automated daily summary at 08:00 Israel local time. |
| MGR-09 | BR-05 | Provide recommendations grounded in returned data, without autonomous transactions. |
| MGR-10 | BR-05 | Communicate in Hebrew and English. |

Owner-only access via private manager Telegram bot and authenticated management app. Authorize before retrieving or sending business data to AI. Use one controlled read-only analytics tool with predefined query types; reuse KPI calculations for dashboard and agent. Revenue = completed sales excluding VAT; gross profit = revenue less captured cost of goods sold; gross margin = gross profit/revenue (zero-revenue handling required); best-selling product = highest units sold in period; outstanding payments = amounts due on active unpaid orders (including VAT); available stock = physical stock less reservations; conversion rate = converted leads/registered leads in selected cohort (define cohort and empty denominator); open tasks exclude completed/cancelled. Agent cannot modify prices, stock, financial records, execute payments, purchase inventory, delete records or override business rules. Report missing data rather than inventing metrics. Date ranges, time zone, aggregation, ties and pagination require design.

---

## 8. Management application

| ID | Parent | Functional requirement |
|---|---|---|
| UI-01 | BR-06 | Dashboard: KPIs, product charts, leads/status, tasks and alerts. |
| UI-02 | BR-06, BR-01 | Customers: view, search, create and update. |
| UI-03 | BR-06, BR-02 | Leads: register, manage consent, review status and confirm conversion. |
| UI-04 | BR-06, BR-03 | Orders: create with products/quantities, record simulated payment, cancel unpaid orders. |
| UI-05 | BR-06, BR-01 | Inventory: view product information and available stock, replenish and adjust with reason. |
| UI-06 | BR-06, BR-03 | Finance: view payments, outstanding amounts, financial documents and links. |
| UI-07 | BR-06, BR-05 | Tasks: review, update and complete. |
| UI-08 | BR-06, BR-05 | AI manager chat: reuse existing authorized manager agent. |

The React interface communicates with a same-origin Python API; its server-side client uses the existing authenticated n8n gateway contract for live reads and writes. No direct browser Airtable access, separate business database or model-controlled financial rules. One authorized owner, English UI, ILS and dd/mm/yyyy dates remain in scope. Supply portable frontend/API source, prebuilt connected assets, dependency pins, server-only configuration example and setup instructions. Keep the isolated sample-data transport separate from live configuration. No yellow presentation notices or offline/demo/synthetic wording appears in rendered UI; truthful data, test and integration limitations remain in the implementation and verification records. The approved Dashboard establishes shared sidebar, typography, spacing, cards, dialogs, black bold table headers and labelled empty states across all eight screens. Actual OIDC/provider/hosting verification remains required before live operation.

---

## 9. Cross-cutting quality and acceptance requirements

| ID | Parent | Requirement |
|---|---|---|
| NFR-01 | BR-01, BR-03, BR-06 | Consistent authoritative records, validated input, correct relationships and reproducible deterministic calculations. |
| NFR-02 | BR-02, BR-03, BR-06 | Prevent duplicate side effects and overselling; define transaction boundaries, concurrency controls and recoverable partial failures. |
| NFR-03 | BR-04, BR-05, BR-06 | Enforce authorized owner/customer boundaries before data access; restrict agent tools; protect credentials and secrets; no unauthorized actions. |
| NFR-04 | BR-02, BR-04, BR-05 | Ground AI responses in authorized sources and verified tool output, handle missing data and resist attempts to override boundaries. |
| NFR-05 | BR-01–BR-07 | Provide necessary logging, validation, errors and controlled fallback; do not silently lose or corrupt business data. |
| NFR-06 | BR-06 | Clear navigation and readable screens, consistent regional formats, understandable feedback. |
| NFR-07 | BR-07 | Verify platform versions, configuration compatibility, integration constraints and reasonable capacity; no unsupported production performance promise. |
| NFR-08 | BR-07 | Deliver complete, maintainable, necessary and proportionate code, configuration and technical documentation; prefer native capabilities. |
| NFR-09 | BR-07 | Use synthetic data and preserve evidence integrity; distinguish designed, prepared, simulated, statically validated and live runtime results. |
| NFR-10 | BR-07 | Maintain full bidirectional traceability and mandatory triple verification with evidence and explicit outstanding runtime validation. |
| NFR-11 | BR-07 | Deliver realistic, readable visual documentation aligned with verified platforms and actual prepared artifacts. |

Requirement IDs consolidate approved scope into stable references; existing FIN/SAL/CS/MGR/UI and architecture/database IDs are retained. The BR and NFR identifiers and parent associations are consolidation mappings, not additional scope; refine mappings in the traceability workbook. Requirements may map many-to-many. Detailed conditions and reciprocal evidence mappings are maintained in Test_and_Verification.xlsx; mapping is not execution.

---

## 10. Verification and test strategy baseline

Use risk-based testing, functional and integration coverage, data integrity, security, AI grounding/boundaries, error handling, usability, capacity and compatibility review. Three distinct mandatory checks for each significant technical component: authoritative source verification, static technical validation, functional/logical verification. Across each check assess completeness, necessity and proportionality. Record exact evidence, methods, versions, actual offline results, expected simulated results, failures and unresolved runtime checks. No fabricated execution logs/screenshots or claims of successful import.

Full bidirectional traceability: BR → functional/non-functional requirements ↔ relevant risks ↔ architecture/design ↔ implementation components (including significant nodes/code, integrations, agent tools and screens) ↔ test conditions/cases or justified verification methods ↔ results/evidence ↔ defects/corrective actions where applicable. Targets: 100% approved requirements addressed/traced and covered by tests or justified checks; all identified risks assessed/addressed appropriately; all components and tests justified; all applicable triple checks completed; zero unjustified components/orphan tests or unresolved blocking defects. Coverage is not runtime execution.

Initial risk inventory (probability/impact/priority): RSK-01 incorrect financial calculations M/H/H; RSK-02 duplicate payments/documents M/H/H; RSK-03 overselling M/H/H; RSK-04 unauthorized access M/H/H; RSK-05 incorrect AI responses H/M/H; RSK-06 inconsistent component data M/H/H; RSK-07 marketing without consent M/H/H; RSK-08 partial transaction failure M/H/H; RSK-09 knowledge loss H/M/H; RSK-10 usability M/L/L. Refine qualitative ratings during design. Initial estimate 60 tests: finance 10, sales/inventory 12, customer agent 8, manager agent 8, app 8, security/integration 8, E2E 6. Counts are planning estimates, not fixed limits.

| ID | Primary E2E scenario |
|---|---|
| E2E-01 | Lead → communication → customer → valid order → payment → documents → inventory → dashboard. |
| E2E-02 | Insufficient inventory → reject → no financial/stock side effects. |
| E2E-03 | Unpaid order cancellation → release reservation. |
| E2E-04 | Customer Telegram question → RAG/product lookup → grounded response. |
| E2E-05 | Low stock → task → owner notification. |
| E2E-06 | KPI calculation → manager answer and dashboard agree. |

Include negative, boundary, unauthorized, duplicate and unavailable-service scenarios; zero activity, knowledge loss, price changes and language support. Maintain two consolidated SQA documents: Test_Strategy.md and Test_and_Verification.xlsx (Overview, Risks, Traceability, Test cases, Verification, Defects, Quality gate). Distinguish Pass/Fail/Blocked/Not run from verification method and simulated or runtime-required status; do not count simulated expected behaviour as observed live result.

---

## 11. Technical and visual deliverables

| ID | Category | Deliverable |
|---|---|---|
| DEL-01 | Product documentation | Business objectives, requirements, scope and rules. |
| DEL-02 | Technical design | Architecture, integrations, schema and business/process diagrams. |
| DEL-03 | Workflows | JSON prepared for import, realistic canvas, node configurations and operating instructions. |
| DEL-04 | Agents | Instructions, model/tool configuration, knowledge and permissions. |
| DEL-05 | Application | React + TypeScript source, prebuilt connected assets, Python API, pinned dependencies and isolated sample configuration. |
| DEL-06 | SQA | Strategy, full traceability, risk/test/verification workbook and referenced evidence. |
| DEL-07 | Final submission | README, setup and demonstration guidance and controlled release package. |

Ten principal documents: README.md, Product_Requirements.md, Solution_Architecture.md, Database_Design.md, Workflow_Design.md, AI_Agent_Design.md, Implementation_Guide.md, Test_Strategy.md, Test_and_Verification.xlsx, Demonstration_Guide.md. Supporting technical files are not extra administrative summaries. Each applicable workflow needs unique ID, requirement links, full canvas, accurate node configuration panels, supported node types/versions/IDs, complete expressions/mappings/code, JSON, placeholders, integration contracts, security/errors, synthetic examples and verification evidence. Design IDs and environment placeholders must be distinguishable from platform-issued IDs; importability not proven without actual import.

Current packaged visual evidence consists of architecture/database diagrams,17 n8n canvases,263 node configuration views,three HTML financial document examples and nine owner-supplied application screenshots covering all eight React pages. The owner accepted those application captures as sufficient to demonstrate the app process. Separate Airtable-view,Telegram,Gmail and Drive-interface visuals are not supplied. On6 December2026,the owner chose to retain these as documented final-package limitations rather than prepare additional visuals. This is an explicit presentation-scope acceptance; it does not supply the absent views or establish platform execution.

Mandatory visual coverage: architecture and end-to-end process diagrams; Airtable table views, field configurations, links and synthetic records; n8n canvas with all nodes/connections/branches and applicable node panels showing supported fields, values, expressions and settings; agent model/tool/prompt/knowledge settings; significant node inputs/expected outputs and exceptions; Telegram examples, manager reports and notifications; Gmail sales/follow-up/document messages; Drive folder representation and financial document examples; all eight React screens including forms, dashboards and chat; SQA expected outputs and actual offline evidence where available. Embed relevant visuals in Markdown and retain original image files using repository-relative links. Label design representations and simulated outputs explicitly; actual captured offline evidence must identify what was executed. Align identifiers, data, visuals, JSON and code; avoid repetitive images that add no implementation value. No fabricated platform screenshots or runtime evidence.

---

## 12. Component responsibilities

The following are requirement-level component identifiers. The current 17 native workflow files are listed in Workflow design §1; no additional family is introduced by the gap corrections.

| Logical component | Purpose |
|---|---|
| WF-FIN-01 | Order validation and calculation |
| WF-FIN-02 | Payment processing |
| WF-FIN-03 | Document generation, storage and email |
| WF-SAL-01 | Lead registration and validation |
| WF-SAL-02 | Sales agent and follow-up |
| WF-SAL-03 | Email response processing |
| WF-SAL-04 | Lead-to-customer conversion |
| WF-SAL-05 | Order and inventory management |
| WF-CS-01 | Customer service agent |
| WF-CS-02 | Knowledge preparation/indexing |
| WF-CS-03 | Product information and availability lookup |
| WF-CS-04 | Customer enquiry escalation |
| WF-MGR-01 | Business manager agent |
| WF-MGR-02 | Analytics and KPI calculations |
| WF-MGR-03 | Daily business summary |
| WF-APP-01 application gateway | Authenticated app request validation and routing |

The current native inventory includes these components plus WF-CORE-01, the existing operational controller. Workflow design §1 is the exact 17-file inventory.

---

## 13. Phase 2 deferral and final readiness

Phase 1 is the complete approved academic product. If a capability becomes disproportionately complex, identify the problem, impact and credible potential solution. With owner approval, defer nonessential implementation to Phase 2, recording affected requirements and risks, Phase 1 limits, residual risk, rationale and verification implications. Preserve essential security, data integrity, validation, reliability and required functionality. Do not treat unresolved blocking defects as acceptable deferrals. Document approved deferrals in the relevant design and verification artifacts and explain them in final academic materials. Approved on 2026-11-29 (Phase 2, not implemented or verified):

| ID | Problem and affected requirements/risks | Phase 1 boundary and residual risk | Potential Phase 2 solution and verification |
|---|---|---|---|
| P2-01 | Partial failure or uncertain provider outcome can block processing; NFR-02/05, RSK-08 | Persistent lock, durable intent journal and authorized manual fail-closed recovery remain mandatory. Residual risk: service interruption until safe reconciliation. | Automated reconciliation and orchestration with proven fencing; verify interrupted writes, duplicate effects, late responses, authorization and recovery. |
| P2-02 | Global serialization limits throughput; NFR-02/07, RSK-03/06 | One global lock, serialized operations, busy handling and consistent snapshots; competing requests must not oversell or duplicate effects. Residual risk: waiting/rejection under contention. | Resource-scoped locking or transactional business data architecture, verified under concurrent load and failure. |
| P2-04 | Unpaid reservations can remain stale; SAL-09, FIN-09, UI-04, NFR-02, RSK-03/06 | No automatic expiry. Reservations persist until confirmed full payment or authorized owner cancellation; unpaid orders remain visible. Residual risk: unused reservations reduce availability pending owner action. | Configurable expiry workflow serialized with payment/cancellation; verify timeout/payment races, release exactly once, reporting and notifications as applicable. |

Rationale: advanced automation and concurrency are disproportionate for the agreed small academic ERP. These three deferrals are approved; no essential Phase 1 safeguard, business requirement, technical blocker or test is waived. P2-03 (high availability/failover and centralized monitoring) remains a separate unapproved candidate. The low-stock episode policy was separately approved on 2026-11-29.



Release criteria: all required artifacts and traceability complete; applicable verification performed; high-priority risks addressed within prepared scope; no unresolved blocking defects or material technical uncertainties; complete and proportionate configuration/code; consistent documents and visuals; no secrets or sensitive records; outstanding runtime verification and prerequisites explicit; academic submission/disclosure requirements resolved; release approved before migration, followed by verification of actual released files.

The college brief describes actual cloud setup/import/execution, Lovable/Base44, Hebrew RTL app and no-code workflows. This design uses prepared implementation, React + TypeScript application with Python API, English UI, nine linked tables, consent-based communication, deterministic transaction controls, public policy RAG and direct product lookup. These are approved product scope choices; institutional acceptance of deviations and exact submission requirements remain to be confirmed. Detailed designs, schemas, API contracts, prompts and configured model candidates are supplied. Actual account/model availability, platform setup, SQL/provider behavior and regulatory/institutional acceptance retain their stated verification limits. No live execution or deployment is asserted.
---

## 14. Current verification and correction status

Current workflow versions, prepared behavior and exact configuration are listed in [Workflow design](Workflow_Design.md).

Verification records and their methods, versions and limitations are maintained in the testing workbook and accompanying evidence.

The current package is assembled and reviewed. The owner accepted the supplied app captures and the documented absence of separate Airtable/Telegram/Gmail/Drive views. Final release approval remains pending; see §11 and the testing register. ISS-002 retains SQL setup prerequisites, ISS-003 the accepted manual-recovery hold, and ISS-004 academic/legal acceptance. Manual Phase 1 remains approved; P2-01/02/04 are conceptual and unimplemented, and P2-03 remains unapproved.


---

## 15. React migration acceptance

The approved Dashboard visual language applies to UI-01..08. Tables use human-readable field labels, black bold headers and retained headings for empty results. Orders show product names/quantities and monetary totals rather than raw JSON. Create/edit forms use compact labelled dialogs. Lead consent editing retains the recorded date; permission is never inferred from product interest. Inventory preserves reservation guards and tasks retain terminal history. UI removal of presentation notices does not remove manual recovery or validation controls. Local browser and API evidence is scoped in React_Migration_Verification_v0.1.json; remaining native/provider and formal test statuses are unchanged.


---

## 16. Release preparation, 6 December 2026

The final presentation scope uses the accepted existing materials with the explicitly documented non-app visual limitations in §11. The application source helper uses an unambiguous filename for Windows builds, and the prebuilt connected frontend is included in Git tracking. No business rule or integration authority changes. GitHub publication requires approval of the exact prepared package and subsequent verification.
