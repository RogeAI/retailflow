# RetailFlow

RetailFlow is an educational automation project, rather than a finished commercial ERP or CRM product. I created it to demonstrate my understanding of n8n workflow design, the sequence of business operations, integrations and the overall development process.

AI supported the project throughout and generated all custom code. I led the business-process definition, workflow direction, project management, revisions and design decisions. The custom code and the visual n8n workflows represent distinct parts of the solution.

To assess the AI-generated code, I applied **AI-CQAF — AI Code Quality Assurance Framework**, which I created. The review focused on correctness, necessary functionality, duplication and unnecessary complexity, supported by documented verification and corrections. This approach helps identify defects and keep the implementation proportionate; it does not guarantee error-free software.

The material that follows explains the business journey, how the workflows fit together, and the evidence supporting the work.


---

## 1. Start here

| Step | Question answered | Material |
|---|---|---|
| 1. Understand | What problem does RetailFlow solve? | [Project requirements](docs/Product_Requirements.md) |
| 2. Understand the design | How does the solution fit together? | [Architecture](docs/Solution_Architecture.md) and [database design](docs/Database_Design.md) |
| 3. Inspect the solution | How are the processes implemented? | [Workflow design](docs/Workflow_Design.md), [agent design](docs/AI_Agent_Design.md), [n8n flows](workflows/), [node views](assets/n8n/index.html) and [application](application/) |
| 4. Reproduce | What configuration and dependencies are needed? | [Implementation guide](docs/Implementation_Guide.md) and [configuration example](application/server.env.example) |
| 5. Verify | How do requirements connect to checks and results? | [Test strategy](testing/Test_Strategy.md), [workbook](testing/Test_and_Verification.xlsx) and [recorded evidence](testing/evidence/) |
| 6. Demonstrate | How is the business journey presented? | [Demonstration guide](docs/Demonstration_Guide.md) |

---

## 2. The business journey

A small retailer sells three computer accessories. RetailFlow connects customer enquiries, consent-based sales follow-up, order reservation, payment recording, stock management and owner reporting. A customer service assistant uses approved policy and catalogue facts. The owner sees deterministic business figures through the application and manager assistant.

For example, reserving an order reduces available stock. Confirming full payment commits the sale and prepares educational financial records. Cancelling an unpaid order releases its reservation. AI helps with language; deterministic rules control prices, totals, consent, stock and business actions.

---

## 3. Repository contents

| Folder | Contents |
|---|---|
| `docs/` | Requirements, architecture, database, workflow and agent design, implementation and demonstration guides |
| `workflows/` | The 17 current inactive n8n workflow JSON files, shared preparation code and configuration sources |
| `application/` | The eight-screen React + TypeScript application, prebuilt connected frontend, Python API and isolated test gateway |
| `assets/` | Matching n8n canvas/node views and educational document examples |
| `testing/` | Test strategy, traceability and verification workbook, recorded evidence and reproducible local checks |

The ten principal documents follow the reading path above. Supporting code, policy, examples and evidence are included where they are needed. There is one current implementation file for each workflow. The node views are labelled design representations and match the supplied JSON.

---

## 4. Run the application

The connected frontend is already built. From `application/` on Windows, double-click `Start_RetailFlow.cmd`, or run these commands in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe start_app.py
```

Open **http://127.0.0.1:8000**. Keep the terminal open while using the app. Stop it with Ctrl+C. Node.js is needed only to change/rebuild the frontend, not to run this package.

The supplied configuration uses isolated sample records dated 29 November 2026. It makes no real AI, email, payment or provider calls. The interface presents normal business screens with the approved clean layout. This does not change the data or integration status. See the [implementation guide](docs/Implementation_Guide.md) for verification and future live configuration.

---

## 5. Verification and scope

The [testing material](testing/Test_Strategy.md) distinguishes authoritative-source review, static validation, local synthetic checks and formal cases that have not been run. Recorded results retain their original versions and limitations; accumulated historical counts are not a current end-to-end pass rate.

The project includes 17 prepared workflow files, eight application screens and nine business tables. Manual Phase 1 recovery is intentional: an uncertain external effect must be reconciled before retrying. Autonomous recovery, advanced concurrency and automatic reservation expiry are future work. Financial examples are educational and are not certified tax documents.

---

## 6. Explore the n8n nodes

For a quick view, open the [gateway canvas](assets/n8n/canvases/WF-APP-01_v0.11.png) and the [workflow design](docs/Workflow_Design.md). Download the repository and open `assets/n8n/index.html` locally to browse all 17 canvases, 263 node panels and full configuration details. The JSON files remain the source for exact node IDs, types, versions, parameters and connections.


The [application gallery](docs/Demonstration_Guide.md#7-accepted-web-application-views) contains the nine accepted application screenshots.


The accepted visual scope includes the supplied app captures and workflow views. Separate Airtable,Telegram,Gmail and Drive-interface visuals remain documented limitations in the requirements and demonstration guide.
