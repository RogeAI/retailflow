# RetailFlow application

Version 0.4, 6 December 2026. React + TypeScript with a Python same-origin API.

## Run on Windows

Double-click `Start_RetailFlow.cmd`. Alternatively, in this directory:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe start_app.py
```

Open http://127.0.0.1:8000. Keep the terminal open. Stop with Ctrl+C. Node.js is not required to run the prebuilt frontend. Python 3.12 was tested; Python 3.15.2 installation on the presentation PC remains to verify.

---

## Data and integration boundary

The default uses isolated sample records dated 29 November 2026. Records reset when the server process restarts. No real AI, email, payment, tax document or external provider operation occurs. The interface has normal business wording without yellow presentation banners. The hosted review uses a separate browser-local adapter. The included `dist/` is the connected version and requires the Python API. Live mode is disabled and requires separately verified server-only configuration, HTTPS and owner identity.

---

## Verify and develop

`python -m unittest discover -s server -p "test*.py"` runs the 69 API/contract tests. Frontend changes require Node 24: `npm ci --ignore-scripts`, `npm run build:connected`. `npm run build` is only for the browser-local review. `node tests/review-api.test.ts` runs that review adapter's assertion suite.

Recovery review, saved receipts and explicit submission remain mandatory. A restored receipt cannot reconstruct/resend a request. Operator acknowledgement clears local display only after separate backend reconciliation. Read the project Implementation guide for the complete limitations and future live setup.


The source helpers use distinct filenames for Windows compatibility, and `dist/` is intentionally included in Git for the prebuilt launcher. The frontend package patch version is0.3.1.
