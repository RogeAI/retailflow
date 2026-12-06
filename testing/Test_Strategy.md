# Test strategy

Version 0.6 · 6 December 2026 · Academic project · Submission candidate

## 1. Objective and authoritative records

Establish that the approved educational solution is complete, coherent and proportionate within the approved preparation scope. Demonstrate supported platform configuration, valid prepared artifacts and logical business behavior without fabricating imports, live integration or runtime results.

[Product requirements](../docs/Product_Requirements.md) defines scope and acceptance. [Test_and_Verification.xlsx](Test_and_Verification.xlsx) is the single test/verification register. Retain its Overview, Risks, Traceability, Test cases, Verification, Defects and Quality gate sheets. Do not create another results workbook or repeat evidence in this strategy.

---

## 2. Risk-based priorities

Probability and impact apply to each identified risk, not to an undifferentiated risk category. Use the existing qualitative ratings in the workbook.

| Priority area | Risks / requirements | Required focus |
|---|---|---|
| Finance and stock | RSK-01/02/03/06/08; FIN, SAL-08/09, NFR-01/02/05 | Integer money/rounding, historical prices/costs, reservation/payment/cancellation, no oversell/duplicate effect, exact partial-failure reconciliation. |
| Access and consent | RSK-04/07; ARCH-09, SAL, NFR-03 | Owner/customer separation, server-side secrets, allowed actions, consent/withdrawal and safe recipient binding. |
| AI and knowledge | RSK-05/09; CS, MGR, NFR-04 | Grounded policy/product facts, missing knowledge, injection/boundaries, deterministic KPIs and language rendering. |
| Usability and consistency | RSK-06/10; UI, NFR-06/08 | Eight screens, readable feedback, honest uncertain outcomes, exact source/design/visual correspondence. |

Prioritize the six existing E2E scenarios. Do not add speculative enterprise load/failover scenarios to this academic scope. Preserve meaningful negative, boundary, exception and unauthorized cases.

---

## 3. Three distinct verification methods

1. **Authoritative source review:** check official version-specific documentation, API/node definitions and source/schema for the actual fields, defaults, IDs, limits and supported operations. Record direct source, date/version, finding and limitation. Check whether native n8n features meet the need before retaining custom code.
2. **Static validation:** parse JSON, inspect schema/IDs/edges/expressions, compile Code where feasible, compare configuration, contracts, visuals and source hashes, and inspect dependencies/unused or duplicated elements. Compilation alone proves neither business correctness nor n8n importability.
3. **Functional/logical verification:** evaluate actual prepared functions/wrappers with synthetic inputs and controlled mocks, or record a clearly labelled logical walkthrough where execution is unavailable. Cover expected outcomes and necessary failures. A written expectation is not an observed test pass.

Across all three methods, verify necessity, completeness and proportionality. Keep required security, validation, error handling and integrity controls. For a changed component, repeat affected checks and its meaningful integration boundaries; reuse unchanged passing evidence with exact version/hash association. Repeated model answers or reruns are not independent or new unique evidence.

---

## 4. Traceability and results

Maintain the existing chain: requirement/business rule ↔ risk ↔ design/component ↔ significant prepared implementation ↔ test or justified verification method ↔ result/evidence ↔ defect. Trace back from components/tests as well as forward from requirements. A planned link does not establish coverage or successful execution.

Each recorded result must identify its scope/version, method, expected result, observed outcome, evidence locator and limitations. Use Pass, Fail, Blocked or Not run separately from the verification method and simulated/runtime-required classification. Keep historical failures and superseded evidence; corrections get explicit links rather than rewriting history. If a source changes, identify affected evidence before claiming it still applies.

Current register: 981 evidence records, 850 recorded local functional passes including two affected regression groups; zero target-runtime passes. Thirty formal cases remain Not run, 99 requirement mappings reconcile, ten risks and three issues remain open. The correction adds 39 new functional check IDs, two affected functional regression groups and nine source/static records. Accumulated observations across revisions are not an end-to-end pass rate. Documentation does not count as a functional pass.

---

## 5. Environments and test data

Use synthetic customers/contacts, the fixed three-product catalogue, educational documents and isolated fixtures. Protect private original-effect recovery data even when synthetic. Never place real credentials or unnecessary personal data in test outputs or visuals.

Keep three environments distinct: local pure/mock checks, the React browser review and connected local sample API and future live target integration. The demo has fixed historical data and simplified mock logic; it does not emulate all production recovery/consent/provider behavior. Local Code wrappers are not the native n8n engine. Source/schema verification does not prove account permissions or external delivery.

---

## 6. Entry, exit and defect handling

Entry for a bounded change requires an approved requirement, exact source baseline, required official sources and known data/contracts. Resolve material policy contradictions before implementing their affected behavior. Unknown environment values remain labelled placeholders.

Exit for that change requires all three applicable checks, justified components, matching documentation/JSON/n8n views, adequate expected-result coverage and no unresolved blocking defect in its scope. The final project additionally requires maintained traceability, complete required submission material and release approval. Runtime checks may remain explicitly unrun under the approved methodology; missing required behavior cannot be labelled complete merely because runtime is excluded.

ISS-005 and ISS-008 are corrected within prepared scope by the current targeted evidence. Matching open low-stock task completion on recovery is approved; no Active-only exception is adopted. Retain ISS-002 SQL setup/compatibility, ISS-003 possible indefinite manual-recovery hold and ISS-004 academic/legal decisions with their precise impact. Do not create duplicate issues for the same known gap. Final package review/approval remains pending.

---

## 7. Proportionate remaining verification

All 99 controlled requirements now have reconciled test/component/evidence associations. The existing Traceability sheet also indexes all 263 current native nodes, eight screens and supporting components. Verification columns I–K provide reverse requirement/case links and current or historical applicability. All 30 formal conditions have been reconciled with current expectations; their recorded execution statuses are unchanged.

The two existing gaps and affected artifacts have targeted correction checks; reuse unchanged evidence. Maintain the reciprocal links as those artifacts change. Do not mark a formal case executed from unrelated helper passes.

Review the final package for correct versions, working relative links, accurate provenance and verification classifications, necessary dependencies, secrets and required disclosures. Preserve approved manual Phase 1 recovery and documented Phase 2 limits. The goal is a defensible college submission, not a claim of production certification.

---

## Repository verification sources

The 17 current workflow exports are in `workflows/`. `testing/fixtures/analytics_reference.json` is a retained historical source fixture used only to construct the mocked daily-report provider response. It is not a current workflow or an import candidate. The actual current MGR-03 Code wrapper remains under test. Historical outcomes and current reproduction runs are separate; reproduced passes do not increase unique coverage.


---

## 8. React migration verification

Do not reclassify the 850 historical local functional observations as a new React pass rate. Current bounded regression execution: 69 Python tests pass (57 existing gateway/owner/recovery cases and 12 new API cases). The TypeScript review-adapter suite passes as a separate assertion group. TypeScript plus review and connected Vite builds pass; the connected bundle omits the review adapter. All eight pages were inspected through the browser. Customer creation with receipt submission, original lead consent-date retention, order/VAT calculation and read-only manager stock answers were observed.

The Verification sheet appends scoped React records and reciprocal UI/architecture mappings without changing the 30 formal Not run statuses, three open issues or zero target-platform runtime passes. The private hosted review uses browser-local sample records. The downloadable connected build uses the Python API and isolated gateway by default. No real OIDC login, Windows installation, n8n execution, external database, model inference or provider effect was verified.


---

## 9. Presentation correction and accepted application captures

Presentation_Cleanup_Verification_v0.1.json records the280 corrected SVG/PNG views, unchanged original configuration/geometry/source, preserved263 HTML node payloads, decoded PNG dimensions, source/manifest associations and visual inspection. The repeated warning sentence and yellow index notice are removed. Provenance remains a small neutral design caption; no execution or provider result is invented. The owner accepted the nine supplied application screenshots as sufficient for the demonstration. This acceptance changes no existing formal test result and requires no additional owner walkthrough.


---

## 10. Release preparation checks

Release_Preparation_Verification_v0.1.json records the exact inventory, relative link/anchor checks, current app build and Git tracking checks, workflow/source parity, disclosure/privacy/credential screening and accepted visual limitations. Authoritative source review, static checks and isolated execution remain distinct. The formatting-module rename changes no business behavior; existing gateway/API results retain their exact source scope. No owner screenshot walkthrough or real provider execution is requested. Thirty formal cases and the three known issues retain their existing statuses. Final package approval and post-migration verification remain separate gates.
