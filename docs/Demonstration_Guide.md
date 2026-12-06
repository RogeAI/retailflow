# Demonstration guide

Version 0.6 · 6 December 2026 · Project presentation · Presentation script draft

## 1. Presentation purpose and materials

Allow approximately 10–12 minutes to explain one coherent business journey. Use the existing application source/demo, n8n visual package and verification workbook. No new integration or feature is needed for this script. Setup instructions are in the [implementation guide](Implementation_Guide.md).

Opening statement: “This project connects sales, customer service, stock, finance and reporting for a small three-product retailer. I will show the business journey, explain the n8n flows and demonstrate the owner interface using the prepared synthetic scenario.”

Before presenting, confirm the local demo actually opens on the presentation machine. The local React browser check is recorded; the presenter must still verify installation on the Windows presentation machine. If unavailable, present an documented walkthrough using the prepared artifacts. Do not turn that fallback into a claim that the UI or integrations ran.

---

## 2. System overview — about one minute

Explain the three responsibilities: Airtable holds business records; n8n owns deterministic processing and bounded AI interactions; React presents the owner interface through the Python API. PostgreSQL provides only serialized coordination/journaling. Show where sales, customer support and owner reporting fit. Explain why business rules sit in the workflows and why the application is a presentation layer.

---

## 3. Owner application — about four minutes

Use a fresh synthetic session. Dashboard date range is 29/11/2026 to 29/11/2026, the fixture's scenario date; it is not today's live data.

| Stop | Show / action | Expected synthetic observation |
|---|---|---|
| Dashboard | Show the KPIs, product sales and stock availability | Revenue ILS 777.00, gross profit ILS 337.00, one paid order, one open task, outstanding ILS 0.00; monitor/keyboard/mouse availability 99/98/100. |
| Customers and Leads | Show search, contact form, explicit consent and owner-confirmed conversion controls | Existing synthetic records; no external contact or marketing send. Product interest does not grant consent. |
| Orders | Select Example Customer; order one Keyboard, other quantities zero | Proposed order ILS 89.00 net, ILS 16.02 VAT, ILS 105.02 gross. |
| Request controls | Review unresolved records; prepare, save receipt, acknowledge saving and explicitly submit | New synthetic Reserved order; physical keyboards remain 98, reserved 1, available 97. Order ID derives from this request, not a fixed screenshot ID. |
| Payment | Select that reserved order and confirm full payment recording; repeat receipt/submit steps | Order Paid; keyboards physical 97/reserved 0/available 97. Revenue ILS 866.00, gross profit ILS 381.00, two paid orders, outstanding zero. |
| Finance, Tasks and manager chat | Show document rows, task controls and ask for revenue | Documents are shown as Prepared with unavailable links; no Drive file/email exists. Chat reports fixture totals and explicitly makes no live AI call. |

The numerical path is covered by isolated gateway/API checks. All eight React pages were inspected in a local browser; a customer receipt flow and order calculation were exercised there. This does not establish n8n/provider execution. Detailed check scope is in React_Migration_Verification_v0.1.json.

Do not click a nonexistent document link or present synthetic records as delivered documents. Explain unpaid cancellation briefly: it releases reservation without reducing physical stock. Keep complex incident recovery out of the main demonstration; one sentence about preserving an uncertain operation ID is sufficient.

---

## 4. n8n flows and nodes — about three minutes

Open `../assets/n8n/index.html` locally and use its HTML viewer. It contains 17 canvases and the matching 263 node panels. Select only the flows needed to explain the example:

| Flow | What to explain |
|---|---|
| WF-APP-01 v0.11 | Owner authentication/allowed action, request routing and controlled response; show an actual configured node panel. |
| WF-SAL-05 v0.4 and WF-FIN-02 v0.4 | Order/reservation versus confirmed full payment; deterministic calculation, stock guards and controlled partial failure. |
| WF-CS-01 v0.3 with WF-CS-02 v0.2 | Customer question, manually prepared public-policy index, current product lookup and grounded response. |
| WF-MGR-01 v0.4 with WF-MGR-02 v0.4 | Owner authorization, deterministic KPI retrieval and bounded language response. |

Use the workflow canvas and node configuration design views. These are aligned to prepared JSON, not captured screenshots of imported workflows. Show supported node names/fields/connections rather than a generic replacement diagram. Keep the full panel pack available for questions; do not present all 263 panels in sequence.

Customer example: “What is the returns policy?” Explain retrieval from approved policy, safe behavior if knowledge is missing, and direct catalogue lookup for current stock. Show the configured prompt/tool boundary; do not invent a model-generated runtime answer or Telegram delivery.

---

## 5. Evidence and limitations — about two minutes

Open [the workbook](../testing/Test_and_Verification.xlsx). Show the reconciled requirement/component/test links, one meaningful recorded check, a negative case and the Defects/Quality gate sheets. Keep detailed methods, historical outcomes and limitations in the testing records.

Explain the three checks simply: official-source accuracy, static artifact consistency and synthetic functional/logical behavior. If asked about outstanding work, refer to the specific open items in the test register. Do not invent results or change their recorded status for the presentation.

Manual Phase 1 recovery is an intentional operating limit; automated recovery/concurrency/expiry are future work. Do not demonstrate a force unlock, unknown-send retry or imaginary autonomous recovery. Educational financial examples are not certified tax documents.

---

## 6. Closing and final readiness

Close by explaining the value: one understandable business journey, grounded assistance, consistent source records and a visible verification trail. Identify what is prepared, what was checked locally and what remains unresolved. The presentation is assembled from the existing material. Final package approval remains a separate step.

Before final presentation: verify the local demo or prepare the labelled walkthrough fallback, select the few matching n8n views, check all displayed values/versions, remove secrets/personal data, and use the approved final package. A future live demo or publication requires its own authorization and evidence; this script does not provide either.

---

## 7. Accepted web application views

The owner accepted the supplied screenshots of Dashboard, Customers, Leads, Orders, Inventory, Finance (Payments and Documents), Tasks and AI manager chat as sufficient to demonstrate the web application process. Use these existing views in the presentation. No additional app screenshots or owner walkthrough is required for this visual demonstration. Screenshot acceptance does not change the recorded scope of functional/API checks or establish external-provider execution.

The workflow visuals use plain titles and configuration fields. Repeated presentation banners have been removed from all17 canvases,263 node panels and the visual index. A small neutral design label preserves provenance; detailed execution and environment limits remain in testing records.

---

### 7.1. Dashboard

![Dashboard](../assets/application/dashboard.webp)

---

### 7.2. Customers

![Customers](../assets/application/customers.webp)

---

### 7.3. Leads

![Leads](../assets/application/leads.webp)

---

### 7.4. Orders

![Orders](../assets/application/orders.webp)

---

### 7.5. Inventory

![Inventory](../assets/application/inventory.webp)

---

### 7.6. Finance payments

![Finance payments](../assets/application/finance-payments.webp)

---

### 7.7. Finance documents

![Finance documents](../assets/application/finance-documents.webp)

---

### 7.8. Tasks

![Tasks](../assets/application/tasks.webp)

---

### 7.9. Manager chat

![Manager chat](../assets/application/manager-chat.webp)


---

## 8. Accepted presentation limits

Use the existing app screenshots and workflow configuration views. The owner chose to document the absent separate Airtable,Telegram,Gmail and Drive-interface views rather than add more visuals before publication. Do not claim those absent views or real provider execution. The package keeps the approved authorship/AI assistance disclosure and testing limitations.
