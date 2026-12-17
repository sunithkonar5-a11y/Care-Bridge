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
    <a href="https://github.com/PaddlePaddle/PaddleOCR"><img src="https://img.shields.io/badge/PaddleOCR_SDK-0052CC?style=for-the-badge" alt="PaddleOCR" /></a>
    <a href="https://groq.com/"><img src="https://img.shields.io/badge/Groq-F55036?style=for-the-badge&logo=groq&logoColor=white" alt="Groq" /></a>
    <a href="https://geniffy.ai/"><img src="https://img.shields.io/badge/Geniffy_SDK-6D28D9?style=for-the-badge" alt="Geniffy" /></a>
    <a href="https://docs.pytest.org/"><img src="https://img.shields.io/badge/pytest-0A9EDC?style=for-the-badge&logo=pytest&logoColor=white" alt="pytest" /></a>
  </p>

  <p>
    <a href="#demo"><img src="https://img.shields.io/badge/Demo-1A56DB?style=for-the-badge" alt="Jump to Demo" /></a>
    <a href="#architecture"><img src="https://img.shields.io/badge/Architecture-0891B2?style=for-the-badge" alt="Jump to Architecture" /></a>
    <a href="#geniffy"><img src="https://img.shields.io/badge/Geniffy-6D28D9?style=for-the-badge" alt="Jump to Geniffy" /></a>
    <a href="#setup"><img src="https://img.shields.io/badge/Setup-16A34A?style=for-the-badge" alt="Jump to Setup" /></a>
    <a href="#api"><img src="https://img.shields.io/badge/API-D97706?style=for-the-badge" alt="Jump to API" /></a>
    <a href="#team"><img src="https://img.shields.io/badge/Tests-475569?style=for-the-badge" alt="Jump to Tests" /></a>
  </p>
</div>

---

## Before vs With CareBridge

Patients managing chronic conditions or repeat visits often move between public hospitals, private clinics, and diagnostic labs with no shared record. Paper prescriptions get lost, and doctors have only a few minutes per visit to reconstruct history.

| Area | Before CareBridge | With CareBridge |
| :--- | :--- | :--- |
| **Hospital Records** | Paper slips scattered across different hospitals and labs | Unified, patient-owned SQLite timeline ordered newest-first across hospitals |
| **Prescription Entry** | Manual typing or unreadable handwriting | `PaddleOCRClient` SDK + Groq extraction followed by a mandatory patient verification gate |
| **Allergy & Test Safety** | Easy to miss drug allergies or repeat recent blood tests | Rule-based checks for drug-class allergy clashes (e.g., `amoxyclav` vs `"penicillin drugs"`) and tests recorded in the last `30` days |
| **Doctor Handover** | Patient tries to recall months of visits and doses from memory | `<100`-word Doctor Briefing combining verified records and Geniffy `recall()`, with `.txt` export and print view |
| **Language & Control** | English-only forms with unclear data retention | `EN \| বাংলা` UI toggle, `"What do you remember?"` viewer, consent-gated signup, and full **Forget Me** deletion |

<p align="right"><a href="#top">Back to top</a></p>

---

## Key Features

- **Consent-Gated Registration & Auth:** Self-service patient signup (`POST /auth/register`) requires explicit consent (`consent_accepted: true`), hashes passwords with `bcrypt`, and isolates records per authenticated session token. Demo guest login and `DEMO_PATIENT_TOKEN` work only when `DEMO_MODE=true`.
- **Prescription OCR & AI Extraction:** Accepts `JPG`, `JPEG`, `PNG`, and `PDF` uploads (up to `10 MB`). Extracts text via `PaddleOCRClient(token=...).ocr(file_path=...)` (`pruned_result["rec_texts"]`), structures fields via Groq (`llama-3.3-70b-versatile`), and surfaces clear errors on failure rather than returning fabricated data.
- **Patient Verification Gate:** Shows the original prescription, raw OCR text, and editable fields side by side. Highlights uncertain fields and requires checkbox confirmation (`confirmed: true`) before saving to SQLite or Geniffy.
- **Doctor Briefing (`<100` words):** Calls Geniffy `recall()` first, combines verified SQLite records + recalled memory notes (treated strictly as supporting notes), asks Groq for a `<100`-word summary listing allergies first, and falls back to the plain SQLite record summary if Groq fails. Raises allergy alerts only when a recorded medicine actually clashes.
- **Rule-Based Safety Checks:** Matches drug classes and regional spellings (`amoxyclav`, `amoxiclav`, `co-amoxiclav`, `penicillin v/g`, `sulpha`, `cefalexin`, etc.) against descriptive entries like `"penicillin drugs"`, plus 30-day repeat-test flags.
- **Bilingual UI (`EN | বাংলা`) & "What do you remember?":** Live English/Bengali interface with a dedicated memory inspector (`GET /memory`) and complete **Forget Me** erasure (`DELETE /patients/me`).

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="demo"></a>

## 🎬 Walkthrough Flow (Test Data Only)

```mermaid
flowchart LR
    S(["1. REGISTER & SAVE<br/>Consent signup + Hospital A<br/>OCR & patient-confirmed save"])
    R(["2. RETURN<br/>Open cross-hospital timeline<br/>Inspect What do you remember?"])
    T(["3. RETRIEVE AT HOSPITAL B<br/>Doctor Briefing recalls history<br/>Under 100 words, allergies first"])
    C(["4. SAFETY & FORGET ME<br/>Flag Amoxyclav / repeat Blood test<br/>Or delete all data with Forget Me"])

    S --> R --> T --> C

    style S fill:#1A56DB,stroke:#1E3A8A,color:#FFFFFF
    style R fill:#0891B2,stroke:#155E75,color:#FFFFFF
    style T fill:#16A34A,stroke:#14532D,color:#FFFFFF
    style C fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF
```

1. **Register / Sign In:** Create an account with the required consent checkbox (or, when `DEMO_MODE=true` in `backend/.env`, use **Continue as Guest** / `01711000001` / `carebridge`).
2. **Hospital A — Upload & Confirm:** Record a visit or upload a prescription image/PDF, verify PaddleOCR + Groq extracted fields, and confirm saving to SQLite and Geniffy.
3. **Hospital B — Doctor Briefing & Safety Check:** Click **Get Briefing** (e.g., `"Fever again"`) to recall Geniffy notes and generate a `<100`-word briefing, and check candidate prescriptions (such as `Amoxyclav`) against recorded allergies (`"penicillin drugs"`) and recent tests.
4. **Inspect or Forget:** Open **What do you remember?** (`GET /memory`) to inspect or search stored memories, or click **Forget Me** to wipe your Geniffy space, SQLite records, uploaded files, sessions, and account.

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="architecture"></a>

## 🏗️ Architecture

```mermaid
flowchart LR
    UI["Next.js 15 Frontend<br/>React 19 + TypeScript"] -->|Bearer Token + JSON / Multipart| API["FastAPI Backend<br/>Port 8000"]

    subgraph Services["Backend Services (backend/app/services/)"]
        AUTH["auth.py<br/>bcrypt + Session Guard"]
        OCR["paddle_ocr.py<br/>PaddleOCRClient SDK"]
        EXT["groq_extractor.py<br/>Groq JSON Extraction"]
        VAL["prescription_validator.py<br/>Uncertainty Flagging"]
        SAF["safety.py<br/>Rule-Based Clash &amp; Repeat Checks"]
        SUM["summary.py<br/>recall() + Groq / Plain Fallback"]
        MEM["memory.py<br/>Geniffy SDK Service"]
    end

    API --> AUTH
    API --> OCR
    OCR -->|PADDLEOCR_ACCESS_TOKEN| PADDLE["PaddleOCR Official SDK"]
    OCR --> EXT
    EXT -->|GROQ_API_KEY| GROQ["Groq API"]
    VAL -->|confirmed = true| DB[("SQLite<br/>carebridge.db")]
    API --> SAF
    SAF --> DB
    API --> SUM
    SUM --> DB
    SUM --> MEM
    SUM -->|Summary fallback on error| DB
    DB --> MEM
    MEM -->|GENIFFY_API_KEY| GEN["Geniffy SDK<br/>Space: user_patient-&lt;id&gt;"]

    style UI fill:#1A56DB,stroke:#1E3A8A,color:#FFFFFF
    style API fill:#0F766E,stroke:#115E59,color:#FFFFFF
    style DB fill:#003B57,stroke:#082F49,color:#FFFFFF
    style PADDLE fill:#0052CC,stroke:#1E3A8A,color:#FFFFFF
    style GROQ fill:#D97706,stroke:#92400E,color:#FFFFFF
    style GEN fill:#6D28D9,stroke:#4C1D95,color:#FFFFFF
```

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="geniffy"></a>

## 🧠 Where Geniffy Is Used

CareBridge pairs SQLite (source of truth for structured records) with the official `geniffy` Python SDK (`Geniffy(api_key=settings.geniffy_api_key)`), keeping all API keys on the backend.

| Capability | Geniffy SDK Call & Scope | Where Used |
| :--- | :--- | :--- |
| **Per-Patient Space Isolation** | `client.space(f"user_patient-{patient_id}")` — one isolated space per authenticated patient (patient ID resolved server-side from session token). | [memory.py](backend/app/services/memory.py), [auth.py](backend/app/auth.py) |
| **Save Confirmed Visits & Allergies (`remember`)** | `space.memories.add(messages=[{"role": "user", "content": note}], external_id=..., said_at=...)` — called **only** after patient confirmation on `PUT /prescriptions/{id}/verify`, `POST /visits`, or `POST /patients/me/allergies` (once per visit, never re-added on restart). | [memory.py](backend/app/services/memory.py), [prescriptions.py](backend/app/routes/prescriptions.py), [visits.py](backend/app/routes/visits.py), [patients.py](backend/app/routes/patients.py) |
| **Doctor Briefing Recall (`recall`)** | `space.briefing(cue=reason_for_visit)` — called before building the `<100`-word Doctor Briefing so recalled notes inform Groq alongside verified SQLite records. | [summary.py](backend/app/services/summary.py), [visits.py](backend/app/routes/visits.py) |
| **"What do you remember?" View** | `space.memories.list(limit=50)` and `space.search(q=query)` exposed via `GET /memory` and rendered in the bilingual UI. | [routes/memory.py](backend/app/routes/memory.py), [MemoryView.tsx](frontend/components/MemoryView.tsx), [AlertsMemoryPanel.tsx](frontend/components/AlertsMemoryPanel.tsx) |
| **Corrections & Edits** | When a medicine, visit, or allergy changes or is deleted (`PUT /visits/{id}`, `DELETE /visits/{id}`, `POST/DELETE /patients/me/allergies`), CareBridge calls `space.memories.correct(memory_id, correction_text)` and/or `space.sources.delete(external_id=...)` so stale memories are never reused. | [memory.py](backend/app/services/memory.py), [visits.py](backend/app/routes/visits.py), [patients.py](backend/app/routes/patients.py) |
| **Full "Forget Me" Erasure (`forget`)** | `client.forget_space(f"user_patient-{patient_id}")` called by `DELETE /patients/me` (and `DELETE /memory?wipe_records=true`), deleting the Geniffy space plus SQLite visits, allergies, prescription documents, uploaded files, auth sessions, and the patient record. | [memory.py](backend/app/services/memory.py), [patients.py](backend/app/routes/patients.py), [routes/memory.py](backend/app/routes/memory.py) |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="setup"></a>

## How to Run CareBridge

### 1. Backend Setup (FastAPI)

Create `backend/.env` from `backend/.env.example` and set your keys (keys never leave the backend and are gitignored):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Edit backend/.env to add PADDLEOCR_ACCESS_TOKEN, GROQ_API_KEY, GENIFFY_API_KEY
# Optional for local synthetic demo user CB-001: set DEMO_MODE=true
uvicorn app.main:app --reload --port 8000
```

*(On macOS/Linux, use `source .venv/bin/activate` and `cp .env.example .env`.)*

- FastAPI runs at `http://localhost:8000` (Swagger UI at `http://localhost:8000/docs`).
- On startup, SQLAlchemy initializes `carebridge.db`. Demo patient `CB-001` is seeded only when `DEMO_MODE=true` and the `patients` table is empty.

### 2. Frontend Setup (Next.js)

```bash
cd frontend
npm install
npm run dev
```

- Web app runs at `http://localhost:3000`.
- Set `NEXT_PUBLIC_API_URL=http://localhost:8000` in `frontend/.env.local` if the backend runs on a different host/port.

### 3. Environment Variables Reference

| Variable | Scope | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | Backend | SQLAlchemy DB URL (default `sqlite:///./carebridge.db`) |
| `PADDLEOCR_ACCESS_TOKEN` | Backend | Token passed to `PaddleOCRClient(token=...)` |
| `GROQ_API_KEY` | Backend | API key for Groq prescription extraction and briefing formatting |
| `GROQ_MODEL` | Backend | Groq model ID (default `llama-3.3-70b-versatile`) |
| `GENIFFY_API_KEY` | Backend | API key passed to `Geniffy(api_key=...)` |
| `DEMO_MODE` | Backend | Set `true` to enable synthetic `CB-001` seeding, `/auth/guest`, and `DEMO_PATIENT_TOKEN` (default `false`) |
| `DEMO_PATIENT_TOKEN` | Backend | Static demo bearer token active only when `DEMO_MODE=true` |
| `ALLOWED_ORIGINS` | Backend | Comma-separated CORS origins (default `http://localhost:3000,http://127.0.0.1:3000`) |
| `MAX_UPLOAD_SIZE_MB` | Backend | Max prescription upload size in MB (default `10`) |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend base URL used by `frontend/services/api.ts` (default `http://localhost:8000`) |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="api"></a>

## API Endpoints

Protected endpoints require `Authorization: Bearer <token>` (or `X-Patient-Token`).

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | No | Service status, `demo_mode` flag, and integration availability |
| `POST` | `/auth/register` | No | Register a patient with required `consent_accepted: true` and `bcrypt` password |
| `POST` | `/auth/login` | No | Sign in with phone and password |
| `POST` | `/auth/guest` | No | Sign in as demo patient `CB-001` (requires `DEMO_MODE=true`) |
| `GET` / `PUT` | `/patients/me` | Yes | Fetch or update authenticated patient profile |
| `DELETE` | `/patients/me` | Yes | Full **Forget Me**: delete Geniffy space, files, docs, allergies, visits, sessions, and patient |
| `POST` / `DELETE` | `/patients/me/allergies` | Yes | Add/update or delete allergies and sync/correct Geniffy memory |
| `POST` / `GET` / `PUT` / `DELETE` | `/visits` | Yes | Create, list, update, or delete visits and sync/correct Geniffy memory |
| `POST` | `/visits/briefing` | Yes | Generate `<100`-word doctor briefing via Geniffy `recall()` + Groq (or plain summary fallback) |
| `POST` | `/visits/safety-check` | Yes | Rule-based allergy clash and 30-day repeat-test checks |
| `POST` | `/prescriptions/upload` | Yes | Upload JPG, JPEG, PNG, or PDF prescription |
| `POST` | `/prescriptions/{id}/process` | Yes | Run `PaddleOCRClient` + Groq extraction + uncertainty validation |
| `PUT` | `/prescriptions/{id}/verify` | Yes | Save verified visit + sync Geniffy (`confirmed: true`) or reject |
| `GET` / `DELETE` | `/memory` | Yes | List/search Geniffy memories (`?query=`) or forget space (`?wipe_records=true` for full Forget Me) |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="team"></a>

## Tests & Verification

Backend test suite ([backend/tests/test_carebridge.py](backend/tests/test_carebridge.py)) fakes `PaddleOCRClient`, Groq, and `Geniffy` to verify auth/consent/bcrypt/`DEMO_MODE`, Hospital A -> Hospital B continuity + `Amoxyclav` clash flagging, and full **Forget Me** deletion:

```bash
cd backend
pytest -v
```

Frontend typecheck and production build:

```bash
cd frontend
npx tsc --noEmit
npm run build
```

> **Disclaimer:** CareBridge is a buildathon prototype using synthetic test data only. Do not upload real patient PHI. CareBridge organizes patient-verified history for clinician review and does not generate diagnoses or prescriptions.

<p align="right"><a href="#top">Back to top</a></p>
