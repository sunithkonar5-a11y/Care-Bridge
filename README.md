<a id="top"></a>

<div align="center">
  <h1>🩺 CareBridge</h1>
  <p><strong>A patient-owned visit, prescription, allergy, and 30-second doctor briefing app that keeps medical history continuous across hospitals.</strong></p>
  <p><code>Buildathon 2026 · PS-01 · Healthcare Track (Continuity of Care Across Hospitals)</code></p>

  <p>
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" /></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /></a>
    <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" /></a>
    <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" /></a>
    <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" /></a>
    <a href="https://www.sqlalchemy.org/"><img src="https://img.shields.io/badge/SQLAlchemy-D71F00?style=for-the-badge&logo=sqlalchemy&logoColor=white" alt="SQLAlchemy" /></a>
    <a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" /></a>
    <a href="https://docs.pydantic.dev/"><img src="https://img.shields.io/badge/Pydantic-E92063?style=for-the-badge&logo=pydantic&logoColor=white" alt="Pydantic" /></a>
    <a href="https://github.com/PaddlePaddle/PaddleOCR"><img src="https://img.shields.io/badge/PaddleOCR-0052CC?style=for-the-badge" alt="PaddleOCR" /></a>
    <a href="https://groq.com/"><img src="https://img.shields.io/badge/Groq-F55036?style=for-the-badge" alt="Groq" /></a>
    <a href="https://geniffy.ai/"><img src="https://img.shields.io/badge/Geniffy-6D28D9?style=for-the-badge" alt="Geniffy" /></a>
    <a href="https://docs.pytest.org/"><img src="https://img.shields.io/badge/pytest-0A9EDC?style=for-the-badge&logo=pytest&logoColor=white" alt="pytest" /></a>
  </p>

  <p>
    <a href="#demo"><img src="https://img.shields.io/badge/Demo-1A56DB?style=for-the-badge" alt="Jump to Demo" /></a>
    <a href="#architecture"><img src="https://img.shields.io/badge/Architecture-0891B2?style=for-the-badge" alt="Jump to Architecture" /></a>
    <a href="#geniffy"><img src="https://img.shields.io/badge/Geniffy-6D28D9?style=for-the-badge" alt="Jump to Geniffy" /></a>
    <a href="#setup"><img src="https://img.shields.io/badge/Setup-16A34A?style=for-the-badge" alt="Jump to Setup" /></a>
    <a href="#api"><img src="https://img.shields.io/badge/API-D97706?style=for-the-badge" alt="Jump to API" /></a>
    <a href="#team"><img src="https://img.shields.io/badge/Team-475569?style=for-the-badge" alt="Jump to Team" /></a>
  </p>
</div>

<!-- TODO: Add hero screenshot of the CareBridge Dashboard and Doctor Briefing view -->

---

## Before vs With CareBridge

Patients managing chronic conditions or repeat visits often move between public hospitals, private clinics, and diagnostic labs with no shared record. Paper prescriptions get lost, and doctors have only a few minutes per visit to reconstruct history.

| Area | Before CareBridge | With CareBridge |
| :--- | :--- | :--- |
| **Hospital Records** | Paper slips scattered across different hospitals and labs | Unified, patient-owned timeline ordered newest-first across hospitals |
| **Prescription Entry** | Manual typing or unreadable handwriting | PaddleOCR + Groq extraction followed by a mandatory patient verification gate |
| **Allergy & Test Safety** | Easy to miss drug allergies or repeat recent blood tests | Live checks for drug-class allergy clashes (`Penicillin`, `Sulfa`, `NSAID`, `Cephalosporin`) and tests recorded in the last `30` days |
| **Doctor Handover** | Patient tries to recall months of visits and doses from memory | Instant 30-second Doctor Briefing with `.txt` export and print view |
| **Language & Control** | English-only forms with unclear data retention | `EN \| বাংলা` UI toggle and one-click **Forget Me / Forget My History** memory deletion |

<p align="right"><a href="#top">Back to top</a></p>

---

## Key Features

<table>
  <thead>
    <tr>
      <th>Feature</th>
      <th>What It Does</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Prescription OCR &amp; AI Extraction</strong></td>
      <td>Accepts JPG, JPEG, PNG, and PDF uploads (up to <code>10 MB</code>). Runs PaddleOCR API + Groq (<code>llama-3.3-70b-versatile</code>) with offline deterministic fallbacks.</td>
    </tr>
    <tr>
      <td><strong>Patient Verification Gate</strong></td>
      <td>Shows original prescription, raw OCR text, and editable fields side by side. Highlights uncertain items and requires checkbox confirmation (<code>confirmed: true</code>) before saving.</td>
    </tr>
    <tr>
      <td><strong>30-Second Doctor Briefing</strong></td>
      <td>Generates a concise summary of active allergies, key diagnoses, latest visit, recent tests, and memory highlights tailored to a reason for visit (e.g., <code>"Fever again"</code>).</td>
    </tr>
    <tr>
      <td><strong>Live Safety Checks</strong></td>
      <td>Flags potential drug-class allergy conflicts and tests already completed or ordered within the past <code>30</code> days while typing a visit or verifying a prescription.</td>
    </tr>
    <tr>
      <td><strong>Per-Patient Contextual Memory</strong></td>
      <td>Syncs verified allergies, diagnoses, medicines, and tests to Geniffy and an in-process local store, with one-click deletion.</td>
    </tr>
    <tr>
      <td><strong>Bilingual UI &amp; Offline Demo Mode</strong></td>
      <td>Switches UI labels between English and Bengali (<code>EN | বাংলা</code>) and falls back to browser <code>localStorage</code> if the backend server is unreachable.</td>
    </tr>
  </tbody>
</table>

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="demo"></a>

## 🎬 3-Minute Demo Flow

Sign in with synthetic demo patient **Mr. Rahman (`CB-001`)** using `01711000001` / `carebridge`, or click **Continue as Guest**.

<!-- TODO: Add 3-minute walkthrough demo video link or animated GIF -->

```mermaid
flowchart LR
    S(["1. SAVE<br/>Upload prescription or log visit<br/>Verify OCR fields and confirm"])
    R(["2. RETURN<br/>Open cross-hospital timeline<br/>Review SSKM, NRS &amp; Private visits"])
    T(["3. RETRIEVE<br/>Click Get Briefing<br/>Enter 'Fever again' for 30s summary"])
    C(["4. CONTINUE<br/>Check allergy &amp; repeat-test alerts<br/>Toggle EN/BN or Forget History"])

    S --> R --> T --> C

    style S fill:#1A56DB,stroke:#1E3A8A,color:#FFFFFF
    style R fill:#0891B2,stroke:#155E75,color:#FFFFFF
    style T fill:#16A34A,stroke:#14532D,color:#FFFFFF
    style C fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF
```

1. **Save:** Open **Add Visit** and upload a prescription image (in demo mode, filenames containing `penicillin` or `amox` load a sample Amoxicillin prescription; other files default to a Viral Fever sample). Review the side-by-side **Verify Extracted Prescription** modal, check the confirmation box, and click **Confirm & Save Visit**.
2. **Return:** Open **Visit History** to inspect past consultations across hospitals (`SSKM Hospital`, `NRS Medical College`, `Private Hospital`, `Medical College Kolkata`) or delete a record.
3. **Retrieve:** Click **Get Briefing** on the Dashboard (default context `"Fever again"`) to view the red **Allergy Alert** banner, **Key Medical History**, **Recent Visit**, and download/print the briefing.
4. **Continue:** Inspect **Alerts & Memory**, update allergies in **Profile**, switch `বাংলা | EN`, or click **Forget My History** to clear contextual memory.

<!-- TODO: Add screenshots of the Verification Modal and 30-second Doctor Briefing -->

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="architecture"></a>

## 🏗️ Architecture

```mermaid
flowchart LR
    UI["Next.js 15 Frontend<br/>React 19 + TypeScript"] -->|Bearer Token + JSON / Multipart| API["FastAPI Backend<br/>Port 8000"]

    subgraph Services["Backend Services (backend/app/services/)"]
        AUTH["auth.py<br/>Session &amp; Token Guard"]
        OCR["paddle_ocr.py<br/>Upload Validation &amp; OCR"]
        EXT["groq_extractor.py<br/>Structured JSON Parser"]
        VAL["prescription_validator.py<br/>Uncertainty Flagging"]
        SAF["safety.py<br/>Allergy &amp; Repeat-Test Alerts"]
        SUM["summary.py<br/>30s Doctor Briefing"]
        MEM["memory.py<br/>Contextual Memory Sync"]
    end

    API --> AUTH
    API --> OCR
    OCR -->|PADDLEOCR_ACCESS_TOKEN| PADDLE["PaddleOCR Official API"]
    OCR -->|No key| OCRFB["Demo OCR Fallback"]
    OCR --> EXT
    EXT -->|GROQ_API_KEY| GROQ["Groq Chat API"]
    EXT -->|No key| EXTFB["Rule-Based Parser"]
    EXT --> VAL
    VAL -->|confirmed = true| DB[("SQLite<br/>carebridge.db")]
    API --> SAF
    SAF --> DB
    API --> SUM
    SUM --> DB
    SUM --> MEM
    DB --> MEM
    MEM -->|GENIFFY_API_KEY: sync &amp; delete| GEN["Geniffy API<br/>patient-id namespace"]
    MEM -->|Local cache / fallback| LMEM[("In-Process Memory Store")]
    UI -.->|Backend unreachable| LS[("Browser localStorage<br/>Offline Fallback")]

    style UI fill:#1A56DB,stroke:#1E3A8A,color:#FFFFFF
    style API fill:#0F766E,stroke:#115E59,color:#FFFFFF
    style DB fill:#003B57,stroke:#082F49,color:#FFFFFF
    style PADDLE fill:#0052CC,stroke:#1E3A8A,color:#FFFFFF
    style GROQ fill:#D97706,stroke:#92400E,color:#FFFFFF
    style GEN fill:#6D28D9,stroke:#4C1D95,color:#FFFFFF
    style OCRFB fill:#475569,stroke:#334155,color:#FFFFFF
    style EXTFB fill:#475569,stroke:#334155,color:#FFFFFF
    style LMEM fill:#475569,stroke:#334155,color:#FFFFFF
    style LS fill:#475569,stroke:#334155,color:#FFFFFF
```

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="geniffy"></a>

## 🧠 How Geniffy Is Used

CareBridge pairs SQLite with Geniffy contextual memory so verified patient facts stay isolated per patient and can be cleared on request.

| Aspect | Behavior in Code | Exact Source Files |
| :--- | :--- | :--- |
| **One Space Per Patient** | Isolated via `user_id = f"patient-{patient_id}"` on Geniffy sync/delete calls and keyed by `patient_id` in `_LOCAL_MEMORY_STORE`. Tokens resolve `patient_id` server-side only. | [memory.py](backend/app/services/memory.py), [auth.py](backend/app/auth.py) |
| **What Is Saved** | `sync_patient_memory` builds entries strictly from verified SQLite rows: active allergies, visit diagnoses, medicines, and medical tests. Unverified OCR output is never synced until `confirmed: true`. | [memory.py](backend/app/services/memory.py), [prescriptions.py](backend/app/routes/prescriptions.py) |
| **When It Is Recalled** | `GET /memory` populates the **Alerts & Memory** sidebar; `POST /visits/briefing` calls `retrieve_patient_memory` with `reason_for_visit` (default `"Fever again"`) for up to 5 `memory_highlights`. *(Note: `retrieve_patient_memory` currently filters `_LOCAL_MEMORY_STORE` in memory rather than calling a remote Geniffy query endpoint.)* | [memory.py](backend/app/routes/memory.py), [summary.py](backend/app/services/summary.py), [AlertsMemoryPanel.tsx](frontend/components/AlertsMemoryPanel.tsx), [DoctorBriefingView.tsx](frontend/components/DoctorBriefingView.tsx), [page.tsx](frontend/app/page.tsx) |
| **Correction** | Updating profile fields, adding/deleting allergies, or updating/deleting visits triggers `sync_patient_memory`, which rebuilds the patient's list from SQLite and pushes it to Geniffy. *(Note: `PUT /visits/{visit_id}` exists on the backend; the current UI exposes delete, not inline visit edit.)* | [visits.py](backend/app/routes/visits.py), [patients.py](backend/app/routes/patients.py) |
| **Deletion** | `DELETE /memory` clears `_LOCAL_MEMORY_STORE[patient_id]`, marks `patient_id` in `_DELETED_MEMORY_PATIENTS` (in-process set), and sends `DELETE {GENIFFY_API_URL}/memories/patient-{patient_id}` if `GENIFFY_API_KEY` is set. Passing `?wipe_records=true` also deletes SQLite `Allergy` and `Visit` rows. | [memory.py](backend/app/routes/memory.py), [memory.py](backend/app/services/memory.py), [AppShell.tsx](frontend/components/AppShell.tsx), [ProfileSettingsView.tsx](frontend/components/ProfileSettingsView.tsx) |

<p align="right"><a href="#top">Back to top</a></p>

---

## Tech Stack & Project Structure

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js `^15.1.6`, React `^19.0.0`, TypeScript `^5.7.3` | Responsive SPA dashboard, verification modal, timeline, and doctor briefing |
| **Styling & Icons** | Tailwind CSS `^4.0.0`, `lucide-react` `^0.469.0` | Light UI styling, print media rules, and icons |
| **Backend API** | FastAPI `>=0.115.0`, Uvicorn `>=0.32.0`, Pydantic `>=2.9.0`, `pydantic-settings` `>=2.6.0` | REST routes, schema validation, and CORS middleware |
| **Database** | SQLAlchemy `>=2.0.36`, SQLite (`carebridge.db`) | Persistence for patients, sessions, visits, medicines, tests, allergies, and uploads |
| **OCR & Extraction** | PaddleOCR API, Pillow `>=10.4.0`, `python-multipart` `>=0.0.12`, `httpx` `>=0.27.2`, Groq (`llama-3.3-70b-versatile`) | Upload validation (JPG/PNG/PDF), OCR text recognition, and structured JSON extraction |
| **Contextual Memory** | Geniffy API + in-process sync cache | Per-patient memory sync and deletion |
| **Testing** | `pytest` `>=8.3.0`, FastAPI `TestClient` | Backend API and workflow integration tests |

<details>
<summary>Project Structure (click to expand)</summary>

```text
Care-Bridge/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── README.md
│   ├── requirements.txt
│   ├── app/
│   │   ├── __init__.py
│   │   ├── auth.py                        # Token session & SHA-256 password helpers
│   │   ├── config.py                      # Pydantic settings loaded from backend/.env
│   │   ├── database.py                    # SQLAlchemy engine & session dependency
│   │   ├── main.py                        # FastAPI app factory & startup seed
│   │   ├── models.py                      # ORM tables (Patient, Visit, Medicine, etc.)
│   │   ├── schemas.py                     # Pydantic request & response schemas
│   │   ├── seed.py                        # Synthetic demo patient Mr. Rahman (CB-001)
│   │   ├── routes/
│   │   │   ├── health.py                  # GET /health
│   │   │   ├── memory.py                  # GET/DELETE /memory
│   │   │   ├── patients.py                # Auth, profile, and allergy routes
│   │   │   ├── prescriptions.py           # Upload, process, file serve, verify routes
│   │   │   └── visits.py                  # Visit CRUD, safety-check, briefing routes
│   │   └── services/
│   │       ├── groq_extractor.py          # Groq LLM & rule-based fallback extractor
│   │       ├── memory.py                  # Geniffy sync/delete & local memory store
│   │       ├── paddle_ocr.py              # Upload validation, PaddleOCR API & fallback
│   │       ├── prescription_validator.py  # Flags missing/uncertain extracted fields
│   │       ├── safety.py                  # Allergy clash & 30-day repeat-test checks
│   │       └── summary.py                 # 30-second doctor briefing builder
│   └── tests/
│       └── test_carebridge.py             # Pytest suite (3 integration test functions)
└── frontend/
    ├── package.json
    ├── next.config.ts
    ├── postcss.config.mjs
    ├── tsconfig.json
    ├── app/
    │   ├── globals.css
    │   ├── layout.tsx
    │   └── page.tsx                       # Main SPA state & screen router
    ├── components/
    │   ├── AddVisitView.tsx
    │   ├── AlertsMemoryPanel.tsx
    │   ├── AppShell.tsx
    │   ├── BrandLogo.tsx
    │   ├── DashboardView.tsx
    │   ├── DoctorBriefingView.tsx
    │   ├── LoginView.tsx
    │   ├── PrescriptionVerifyModal.tsx
    │   ├── ProfileSettingsView.tsx
    │   └── VisitHistoryView.tsx
    ├── lib/
    │   └── i18n.ts                        # English & Bengali (বাংলা) UI translations
    ├── services/
    │   └── api.ts                         # Fetch client + localStorage offline fallback
    └── types/
        └── carebridge.ts                  # TypeScript data models
```

</details>

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="setup"></a>

## Setup & Environment Variables

Every backend and frontend environment variable has a default or local fallback, so CareBridge runs locally without external API keys.

<details>
<summary>Backend Setup — Windows (PowerShell / CMD)</summary>

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

- FastAPI runs at `http://localhost:8000` (Swagger UI at `http://localhost:8000/docs`).
- On startup, `lifespan` creates SQLite tables and seeds synthetic demo patient `CB-001`.

</details>

<details>
<summary>Backend Setup — macOS / Linux</summary>

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

- FastAPI runs at `http://localhost:8000` (Swagger UI at `http://localhost:8000/docs`).
- On startup, `lifespan` creates SQLite tables and seeds synthetic demo patient `CB-001`.

</details>

<details>
<summary>Frontend Setup — Windows &amp; macOS / Linux</summary>

```bash
cd frontend
npm install
npm run dev
```

- Web app runs at `http://localhost:3000`.
- If the backend runs on another URL, create `frontend/.env.local` with `NEXT_PUBLIC_API_URL=http://localhost:8000`.
- Lint and production build commands:

```bash
cd frontend
npm run lint
npm run build
```

</details>

<details>
<summary>Environment Variables Reference (Backend &amp; Frontend)</summary>

| Variable | Scope | Purpose | Required / Optional |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Backend | SQLAlchemy DB URL (defaults to `sqlite:///.../backend/carebridge.db`; `.env.example` sets `sqlite:///./carebridge.db`) | Optional |
| `PADDLEOCR_ACCESS_TOKEN` | Backend | Bearer token for PaddleOCR Official API | Optional (falls back to demo OCR transcripts) |
| `PADDLEOCR_API_URL` | Backend | PaddleOCR endpoint (default: `https://api.aistudio.baidu.com/paddleocr/v1/ocr`) | Optional |
| `GROQ_API_KEY` | Backend | API key for Groq structured prescription extraction | Optional (falls back to rule-based parser) |
| `GROQ_MODEL` | Backend | Groq chat model ID (default: `llama-3.3-70b-versatile`) | Optional |
| `GENIFFY_API_KEY` | Backend | API key for Geniffy memory sync and deletion | Optional (falls back to in-process store) |
| `GENIFFY_API_URL` | Backend | Geniffy API base URL (default: `https://api.geniffy.ai/v1`; not in `.env.example`) | Optional |
| `DEMO_PATIENT_TOKEN` | Backend | Static bearer token mapped to `CB-001` (default: `carebridge-demo-token-cb001`) | Optional |
| `ALLOWED_ORIGINS` | Backend | Comma-separated CORS origins (default: `http://localhost:3000,http://127.0.0.1:3000`) | Optional |
| `MAX_UPLOAD_SIZE_MB` | Backend | Max upload size in MB (default: `10`) | Optional |
| `UPLOAD_DIR` | Backend | Directory for stored prescription uploads (default: `backend/uploads`; not in `.env.example`) | Optional |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend base URL used by `frontend/services/api.ts` (default: `http://localhost:8000`) | Optional |

</details>

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="api"></a>

## API Endpoints

Protected endpoints require `Authorization: Bearer <token>` (or `X-Patient-Token`).

<details>
<summary>All 21 Backend Routes (click to expand)</summary>

| Method | Path | Auth | Purpose | Source |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | No | Service status, version, and live/fallback flags for PaddleOCR, Groq, and Geniffy | [health.py](backend/app/routes/health.py) |
| `POST` | `/auth/login` | No | Sign in with phone and password; returns bearer token and patient profile | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/auth/guest` | No | Sign in as guest for demo patient `CB-001`; returns bearer token and profile | [patients.py](backend/app/routes/patients.py) |
| `GET` | `/patients/me` | Yes | Fetch authenticated patient profile and allergies | [patients.py](backend/app/routes/patients.py) |
| `PUT` | `/patients/me` | Yes | Update profile fields (`name`, `date_of_birth`, `phone`, `blood_group`, `preferred_language`, `next_follow_up_note`) and sync memory | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/patients/me/allergies` | Yes | Add or update an allergy record and sync memory | [patients.py](backend/app/routes/patients.py) |
| `DELETE` | `/patients/me/allergies/{allergy_id}` | Yes | Remove an allergy record and sync memory | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/visits` | Yes | Create a visit with medicines, tests, and allergies; syncs memory | [visits.py](backend/app/routes/visits.py) |
| `GET` | `/visits` | Yes | List visits for the current patient, newest first | [visits.py](backend/app/routes/visits.py) |
| `POST` | `/visits/briefing` | Yes | Generate a 30-second doctor briefing with optional `reason_for_visit` | [visits.py](backend/app/routes/visits.py) |
| `POST` | `/visits/safety-check` | Yes | Check candidate medicines and tests for allergy clashes and 30-day repeat tests | [visits.py](backend/app/routes/visits.py) |
| `GET` | `/visits/{visit_id}` | Yes | Fetch a single owned visit | [visits.py](backend/app/routes/visits.py) |
| `PUT` | `/visits/{visit_id}` | Yes | Update an owned visit (and optionally replace medicines/tests) and sync memory | [visits.py](backend/app/routes/visits.py) |
| `DELETE` | `/visits/{visit_id}` | Yes | Delete an owned visit and sync memory | [visits.py](backend/app/routes/visits.py) |
| `POST` | `/prescriptions/upload` | Yes | Upload a JPG, JPEG, PNG, or PDF prescription (`file` form field) | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `POST` | `/prescriptions/{document_id}/process` | Yes | Run OCR, structured extraction, and uncertainty validation | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `GET` | `/prescriptions/{document_id}` | Yes | Fetch prescription metadata, OCR text, and extracted JSON | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `GET` | `/prescriptions/{document_id}/file` | Yes | Download/view the original uploaded prescription file | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `PUT` | `/prescriptions/{document_id}/verify` | Yes | Save verified visit + sync memory (`confirmed: true`) or reject (`action: "reject"`) | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `GET` | `/memory` | Yes | Retrieve patient contextual memory with optional `?query=` filter | [memory.py](backend/app/routes/memory.py) |
| `DELETE` | `/memory` | Yes | Clear contextual memory (`?wipe_records=true` also deletes SQLite visits and allergies) | [memory.py](backend/app/routes/memory.py) |

</details>

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="safety"></a>

## 🛡️ Safety and Privacy

- **Consent & user control:** Saving OCR-extracted records requires an explicit patient confirmation checkbox (`confirmed: true` on `PUT /prescriptions/{document_id}/verify`), and clearing memory via **Forget Me / Forget My History** triggers a browser confirmation prompt (`window.confirm`). *Limitation:* there is no separate pre-upload consent dialog before sending files to external PaddleOCR/Groq APIs when live keys are configured.
- **Patient verification of OCR text:** Both [PrescriptionVerifyModal.tsx](frontend/components/PrescriptionVerifyModal.tsx) and [prescription_validator.py](backend/app/services/prescription_validator.py) flag missing hospital names, diagnoses, dates, dosages, frequencies, or `"as written"` text so unverified OCR output never enters visit history or memory.
- **Allergy & repeat-test alerts:** [safety.py](backend/app/services/safety.py) checks medicines against active allergies (exact/substring match plus `Penicillin`, `Sulfa`, `NSAID`, and `Cephalosporin` synonym groups) and checks tests against records from the past `30` days.
- **Test data only:** Seeds only synthetic patient **Mr. Rahman (`CB-001`)**. Do not upload real patient PHI to this buildathon prototype.
- **Prototype limitations:** No self-service patient signup endpoint; passwords use unsalted SHA-256 ([auth.py](backend/app/auth.py)); `DEMO_PATIENT_TOKEN` acts as a static token for `CB-001`; `DELETE /memory?wipe_records=true` does not delete `PrescriptionDocument` rows or files in `backend/uploads/`; `_DELETED_MEMORY_PATIENTS` in [memory.py](backend/app/services/memory.py) resets on server restart.
- **Not medical advice:** CareBridge organizes patient-verified records and surfaces alerts for clinician review. It does not diagnose conditions, recommend or change medicines, or replace medical care.

<p align="right"><a href="#top">Back to top</a></p>

---

## Demo Mode and Fallbacks

| Missing Key / Condition | Component Affected | Simulated / Fallback Behavior |
| :--- | :--- | :--- |
| No `PADDLEOCR_ACCESS_TOKEN` | [paddle_ocr.py](backend/app/services/paddle_ocr.py) | `_demo_ocr_fallback` returns synthetic SSKM or Private Hospital text based on filename keywords (`penicillin`/`amox`/`clash`, `diabetes`/`hba1c`, ASCII text containing `Diagnosis:`, or default viral fever text), labeled `paddleocr-demo-fallback`. |
| No `GROQ_API_KEY` | [groq_extractor.py](backend/app/services/groq_extractor.py) | `_rule_based_extract` parses OCR text lines with deterministic regex rules. |
| No `GENIFFY_API_KEY` | [memory.py](backend/app/services/memory.py) | Stores memory entries in `_LOCAL_MEMORY_STORE` (in-process dict synced with SQLite) with provider `carebridge-contextual-memory`. |
| Backend unreachable | [api.ts](frontend/services/api.ts) | Catches network `TypeError` and falls back to browser `localStorage` (`carebridge_demo_fallback_v2`) seeded with `CB-001` for login, visits, safety checks, briefings, memory, and demo OCR verification. |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="team"></a>

## Tests, Future Work, and Team

### Tests
Backend integration tests are in [backend/tests/test_carebridge.py](backend/tests/test_carebridge.py) (3 test functions covering health/auth isolation, upload/OCR/verification, and safety checks/briefing/memory deletion with temporary SQLite databases):

```bash
cd backend
pytest
```

Frontend lint and build:

```bash
cd frontend
npm run lint
npm run build
```

<!-- TODO: Add automated frontend unit/E2E tests and mocked HTTP tests for PaddleOCR, Groq, and Geniffy -->

### Future Work
- Multi-patient registration, salted password hashing (`bcrypt`/`argon2`), and expiring tokens.
- Remote Geniffy semantic query retrieval in `retrieve_patient_memory` and persistent deletion state in SQLite.
- Explicit consent prompt prior to external OCR/LLM transmission and file cleanup on `wipe_records=true`.
- Inline UI editing for saved visits (`PUT /visits/{visit_id}` exists on the backend) and Bengali localization for generated briefings.

### Team
<!-- TODO: Add Studio1 Buildathon 2026 team member names, roles, and GitHub/LinkedIn links -->
- **TODO:** Add team member names and roles for Studio1 Buildathon 2026.

<p align="right"><a href="#top">Back to top</a></p>
