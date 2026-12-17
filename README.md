# CareBridge

Patient-controlled medical history and prescription verification app built for **Studio1 Buildathon 2026** — **Track:** Healthcare | **Problem Statement:** PS-01 (Continuity of Care Across Hospitals).

---

## 1. Overview

| Field | Details |
| :--- | :--- |
| **Project Name** | CareBridge (v2.0.0) |
| **One-Line Pitch** | A patient-owned visit, prescription, allergy, and 30-second doctor briefing app that keeps medical history continuous across hospitals. |
| **Event & Track** | Studio1 Buildathon 2026 — Healthcare |
| **Problem Statement** | PS-01: Continuity of Care Across Hospitals |

---

## 2. The Problem, Who It Affects, and What Changes

**The problem:** Patients often visit multiple clinics, diagnostic labs, and public or private hospitals without a shared electronic record. Paper prescriptions are lost or hard to read, and doctors in a new hospital lack context on past diagnoses, allergies, ongoing medicines, and recent tests.

**Who it affects:**
- **Patients and caregivers** managing chronic conditions (such as diabetes or hypertension) or repeat acute visits across different hospitals, especially elderly patients and bilingual (`English` / `বাংলা`) families.
- **Doctors and clinicians** who have only a few minutes per consultation to reconstruct a patient's history and check for drug allergies or recently completed tests.

**What changes with CareBridge:**
- Patients store verified visits, medicines, test results, and allergies in one patient-controlled timeline.
- Uploaded prescriptions go through OCR and structured extraction, then stop at a mandatory **patient verification screen** before anything is saved.
- Before or during a consultation, patients can generate a **30-second Doctor Briefing** and see automated **allergy clash** and **repeat-test** flags.

---

## 3. Key Features

- **Prescription OCR & Structured Extraction:** Upload JPG, JPEG, PNG, or PDF prescriptions (`10 MB` max). Uses PaddleOCR API for text recognition and Groq (`llama-3.3-70b-versatile`) for structured JSON extraction, with offline demo fallbacks.
- **Patient Verification Gate:** Side-by-side view of the original prescription, raw OCR text, and editable fields. Highlights uncertain fields (e.g., missing diagnosis, date, dosage, or `"As written"` instructions) and requires explicit checkbox confirmation before saving.
- **30-Second Doctor Briefing:** Summarizes active allergies, key history, most recent visit, recent tests, and contextual memory highlights based on the current reason for visit (e.g., `"Fever again"`), with `.txt` download and print view.
- **Safety Alerts:** Flags potential drug-class allergy clashes (`Penicillin`, `Sulfa`, `NSAID`, `Cephalosporin`, plus exact/substring allergy matches) and tests already recorded within the last `30` days.
- **Contextual Memory (Geniffy + Local Sync):** Maintains per-patient memory of verified visits, active allergies, medicines, and tests, with a one-click **Forget Me / Forget My History** option.
- **Bilingual UI (`EN | বাংলা`):** Full interface translation toggle between English and Bengali persisted to the patient profile. *(Note: Backend-generated doctor briefing text and OCR transcripts remain in English/original script.)*
- **Offline / Keyless Demo Mode:** Works without external API keys on the backend and falls back to browser `localStorage` if the FastAPI server is unreachable.

---

## 4. 3-Minute Demo Flow: Save, Return, Retrieve, Continue

Use the pre-seeded synthetic patient **Mr. Rahman (`CB-001`)** (`01711000001` / `carebridge`, or click **Continue as Guest**).

1. **Save (New Visit & OCR Verification):**
   - Open **Add Visit** and upload a prescription image (in demo mode, naming a file with `penicillin` or `amox`, e.g., `amox_rx.png`, triggers a sample Amoxicillin prescription; otherwise it defaults to a Viral Fever prescription).
   - Review the side-by-side **Verify Extracted Prescription** modal, edit any uncertain fields, observe the live **Allergy Clash** (Amoxicillin vs. Penicillin) or **Recent Test** (`HbA1c`) alert, check the confirmation box, and click **Confirm & Save Visit**.
2. **Return (Cross-Hospital Timeline):**
   - Navigate to **Visit History** to view records across multiple hospitals (`SSKM Hospital`, `NRS Medical College`, `Private Hospital`, `Medical College Kolkata`) and inspect details or delete a visit.
3. **Retrieve (30-Second Doctor Briefing):**
   - Return to **Dashboard** and click **Get Briefing** (or enter `"Fever again"` and click **Update**).
   - Review the red **Allergy Alert** banner, **Key Medical History**, **Recent Visit**, and download or print the summary for the next doctor.
4. **Continue (Memory Control & Profile Updates):**
   - Check the **Alerts & Memory** panel on the right to see recalled items, toggle `বাংলা | EN`, add or remove allergies in **Profile**, or click **Forget My History** to clear contextual memory.

---

## 5. Architecture

```mermaid
flowchart LR
    U[Patient / Caregiver<br/>Next.js 15 Web UI] -->|Bearer Token + JSON / Multipart| API[FastAPI Backend<br/>Port 8000]

    subgraph Services["Backend Services"]
        AUTH[Auth & Session<br/>auth.py]
        OCR[OCR Service<br/>paddle_ocr.py]
        EXT[Structured Extractor<br/>groq_extractor.py]
        VAL[Validator<br/>prescription_validator.py]
        SAF[Safety Checks<br/>safety.py]
        SUM[Doctor Briefing<br/>summary.py]
        MEM[Memory Sync<br/>memory.py]
    end

    API --> AUTH
    API --> OCR
    OCR -->|Live Key| PADDLE[PaddleOCR Official API]
    OCR -->|No Key| OCRFB[Demo OCR Fallback]
    OCR --> EXT
    EXT -->|Live Key| GROQ[Groq Chat API]
    EXT -->|No Key| EXTFB[Rule-Based Parser]
    EXT --> VAL
    VAL -->|Patient Confirms| DB[(SQLite<br/>carebridge.db)]
    API --> SAF
    SAF --> DB
    API --> SUM
    SUM --> DB
    SUM --> MEM
    DB --> MEM
    MEM -->|Live Key: sync & delete| GEN[Geniffy API<br/>patient-id namespace]
    MEM -->|Fallback / Local Cache| LMEM[(In-Process Memory Store)]
    U -.->|Backend Unreachable| LS[(Browser localStorage<br/>Fallback)]
```

---

## 6. How Geniffy Is Used

CareBridge pairs SQLite persistence with Geniffy contextual memory so verified patient facts stay organized per patient and can be cleared on request.

- **One space per patient:** Every patient is isolated under `user_id = f"patient-{patient_id}"` when syncing to `POST {GENIFFY_API_URL}/memories/sync` and deleting via `DELETE {GENIFFY_API_URL}/memories/patient-{patient_id}`, and keyed by `patient_id` in `_LOCAL_MEMORY_STORE` in [backend/app/services/memory.py](backend/app/services/memory.py). Patient authentication resolves `patient_id` strictly from the session token in [backend/app/auth.py](backend/app/auth.py).
- **What is saved:** `sync_patient_memory` in [backend/app/services/memory.py](backend/app/services/memory.py) builds memory items **only from verified SQLite records**:
  - Active allergies (`category: "allergy"`)
  - Visits with diagnoses (`category: "visit"`)
  - Prescribed medicines (`category: "medicine"`)
  - Medical tests and results/statuses (`category: "test"`)
  - Unverified OCR extractions are **not** synced until the patient explicitly confirms in [backend/app/routes/prescriptions.py](backend/app/routes/prescriptions.py) (`PUT /prescriptions/{document_id}/verify` with `confirmed: true`).
- **When it is recalled:**
  - `GET /memory` in [backend/app/routes/memory.py](backend/app/routes/memory.py) loads memory for the **Alerts & Memory** sidebar in [frontend/components/AlertsMemoryPanel.tsx](frontend/components/AlertsMemoryPanel.tsx) (wired in [frontend/app/page.tsx](frontend/app/page.tsx)).
  - `POST /visits/briefing` in [backend/app/routes/visits.py](backend/app/routes/visits.py) calls `retrieve_patient_memory` inside [backend/app/services/summary.py](backend/app/services/summary.py) using `reason_for_visit` (default UI query `"Fever again"` in [frontend/components/DoctorBriefingView.tsx](frontend/components/DoctorBriefingView.tsx)) and attaches up to 5 `memory_highlights`.
  - **Implementation note (partly working):** While `sync_patient_memory` and `delete_patient_memory` call the Geniffy HTTP endpoints when `GENIFFY_API_KEY` is configured, `retrieve_patient_memory` in [backend/app/services/memory.py](backend/app/services/memory.py) currently queries `_LOCAL_MEMORY_STORE[patient_id]` in memory (matching query keywords and always preserving allergy items) rather than querying a remote Geniffy search endpoint.
- **Correction:** Any verified update—editing or deleting a visit in [backend/app/routes/visits.py](backend/app/routes/visits.py), updating profile fields, or adding/removing allergies in [backend/app/routes/patients.py](backend/app/routes/patients.py)—triggers `sync_patient_memory` to rebuild the patient's memory entries from SQLite and push the updated list to Geniffy. *(Note: `PUT /visits/{visit_id}` exists on the backend, though the current UI only exposes visit deletion, not inline visit editing.)*
- **Deletion:** `DELETE /memory` in [backend/app/routes/memory.py](backend/app/routes/memory.py) calls `delete_patient_memory` in [backend/app/services/memory.py](backend/app/services/memory.py):
  - Default (`wipe_records=false`, triggered by **Forget Me** / **Forget My History** in [frontend/components/AppShell.tsx](frontend/components/AppShell.tsx), [frontend/components/AlertsMemoryPanel.tsx](frontend/components/AlertsMemoryPanel.tsx), and [frontend/components/ProfileSettingsView.tsx](frontend/components/ProfileSettingsView.tsx)): clears `_LOCAL_MEMORY_STORE[patient_id]`, marks the patient as deleted in `_DELETED_MEMORY_PATIENTS` until a new verified save happens, and sends `DELETE` to Geniffy when configured.
  - With `?wipe_records=true`: also deletes the patient's `Allergy` and `Visit` rows (cascading to `Medicine` and `MedicalTest`) from SQLite. *(Note: `_DELETED_MEMORY_PATIENTS` is held in process memory and resets if the backend server restarts.)*

---

## 7. Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js (`^15.1.6`), React (`^19.0.0`), TypeScript (`^5.7.3`) | Responsive single-page dashboard, verification modal, timeline, and doctor briefing UI |
| **Styling & Icons** | Tailwind CSS (`^4.0.0`), `lucide-react` (`^0.469.0`) | UI components, print styles, and medical icons |
| **Backend API** | FastAPI (`>=0.115.0`), Uvicorn (`>=0.32.0`), Pydantic (`>=2.9.0`), `pydantic-settings` (`>=2.6.0`) | REST endpoints, request/response validation, and CORS middleware |
| **Database** | SQLAlchemy (`>=2.0.36`), SQLite (`carebridge.db`) | Persistent storage for patients, sessions, visits, medicines, tests, allergies, and documents |
| **OCR & File Handling** | PaddleOCR Official API, Pillow (`>=10.4.0`), `python-multipart` (`>=0.0.12`), `httpx` (`>=0.27.2`) | Upload validation (JPG/PNG/PDF) and prescription text extraction |
| **Structured Extraction** | Groq Chat Completions API (`llama-3.3-70b-versatile`) | Converts raw OCR text into structured JSON fields with uncertainty flags |
| **Contextual Memory** | Geniffy API + in-process sync cache | Per-patient memory sync (`sync`) and deletion (`Forget Me`) |
| **Testing** | `pytest` (`>=8.3.0`), FastAPI `TestClient` | Backend API and workflow integration tests |

---

## 8. Project Structure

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
│   │   ├── auth.py                        # Token session & password helpers
│   │   ├── config.py                      # Environment settings (Pydantic)
│   │   ├── database.py                    # SQLAlchemy engine & session setup
│   │   ├── main.py                        # FastAPI app factory & lifespan seed
│   │   ├── models.py                      # ORM models (Patient, Visit, Medicine, etc.)
│   │   ├── schemas.py                     # Pydantic request/response schemas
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
│       └── test_carebridge.py             # Pytest suite (3 end-to-end test functions)
└── frontend/
    ├── package.json
    ├── next.config.ts
    ├── postcss.config.mjs
    ├── tsconfig.json
    ├── app/
    │   ├── globals.css
    │   ├── layout.tsx
    │   └── page.tsx                       # Main SPA state & view router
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
    │   └── i18n.ts                        # English & Bengali (বাংলা) UI strings
    ├── services/
    │   └── api.ts                         # Fetch client + localStorage offline fallback
    └── types/
        └── carebridge.ts                  # Shared TypeScript interfaces
```

---

## 9. Setup (Windows & macOS/Linux)

### Prerequisites
- Python (`venv` and `pip`)
- Node.js and `npm`

### Backend Setup (`http://localhost:8000`)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Swagger API docs are served at `http://localhost:8000/docs`. On startup, `lifespan` creates SQLite tables and seeds demo patient `CB-001`.

### Frontend Setup (`http://localhost:3000`)

**Windows and macOS / Linux:**
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. If the backend runs on a different host or port, create `frontend/.env.local` with:
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

To create a production build or run lint checks:
```bash
cd frontend
npm run lint
npm run build
```

---

## 10. Environment Variables

All backend variables are read by [backend/app/config.py](backend/app/config.py) from `backend/.env`. Every variable has a default or fallback, so the app runs out of the box without editing secrets.

| Variable | Scope | Purpose | Required / Optional |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Backend | SQLAlchemy connection string (defaults to `sqlite:///.../backend/carebridge.db`; `.env.example` sets `sqlite:///./carebridge.db`) | Optional |
| `PADDLEOCR_ACCESS_TOKEN` | Backend | Bearer token for PaddleOCR Official API | Optional (falls back to demo OCR transcripts) |
| `PADDLEOCR_API_URL` | Backend | PaddleOCR API endpoint (default: `https://api.aistudio.baidu.com/paddleocr/v1/ocr`) | Optional |
| `GROQ_API_KEY` | Backend | API key for Groq structured prescription extraction | Optional (falls back to rule-based parser) |
| `GROQ_MODEL` | Backend | Groq chat model name (default: `llama-3.3-70b-versatile`) | Optional |
| `GENIFFY_API_KEY` | Backend | API key for Geniffy memory sync and deletion | Optional (falls back to in-process store) |
| `GENIFFY_API_URL` | Backend | Geniffy base URL (default: `https://api.geniffy.ai/v1`; not listed in `.env.example`) | Optional |
| `DEMO_PATIENT_TOKEN` | Backend | Static bearer token accepted for demo patient `CB-001` (default: `carebridge-demo-token-cb001`) | Optional |
| `ALLOWED_ORIGINS` | Backend | Comma-separated CORS origins (default: `http://localhost:3000,http://127.0.0.1:3000`) | Optional |
| `MAX_UPLOAD_SIZE_MB` | Backend | Max prescription upload size in MB (default: `10`) | Optional |
| `UPLOAD_DIR` | Backend | Directory for stored prescription uploads (default: `backend/uploads`; not listed in `.env.example`) | Optional |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend base URL used by `frontend/services/api.ts` (default: `http://localhost:8000`) | Optional |

---

## 11. API Endpoints

Protected endpoints require `Authorization: Bearer <token>` (or `X-Patient-Token`).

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

---

## 12. Safety and Privacy

- **Consent & user control:**
  - Patients explicitly confirm OCR-extracted records before anything is written to visit history or synced to memory (`confirmed: true` required on `PUT /prescriptions/{document_id}/verify`).
  - Clearing contextual memory via **Forget Me / Forget My History** requires a browser confirmation prompt (`window.confirm`).
  - **Limitation:** There is currently no separate consent dialog before sending uploaded files to third-party OCR/LLM APIs when `PADDLEOCR_ACCESS_TOKEN` or `GROQ_API_KEY` are configured.
- **Patient verification of OCR text:**
  - Both the frontend modal (`PrescriptionVerifyModal.tsx`) and backend (`prescription_validator.py`, `prescriptions.py`) prevent unconfirmed OCR output from entering the medical record. Missing hospital names, diagnoses, prescription dates, dosages, frequencies, or `"as written"` lines are flagged as uncertain.
- **Allergy and repeat-test alerts:**
  - `safety.py` checks candidate medicines against active patient allergies using exact/substring matching plus a drug-class map (`Penicillin`, `Sulfa`, `NSAID`, `Cephalosporin`).
  - Candidate tests are compared against recorded tests from the past `30` days to flag potential duplicates for review.
- **Test data only:**
  - The database seeds only synthetic patient **Mr. Rahman (`CB-001`)**. Do not upload real patient PHI into this buildathon prototype without proper hardening.
- **Current limitations:**
  - No self-service patient signup/registration endpoint (only seeded demo user `CB-001`).
  - Passwords use unsalted SHA-256 (`auth.py`), and `DEMO_PATIENT_TOKEN` acts as a static fallback token for `CB-001`—not suitable for production deployment.
  - `DELETE /memory?wipe_records=true` deletes visits and allergies in SQLite, but does not delete `PrescriptionDocument` rows or uploaded files from `backend/uploads/`.
  - `_DELETED_MEMORY_PATIENTS` in `memory.py` is stored in Python process memory and resets on server restart.
- **Not medical advice:**
  - CareBridge organizes patient-verified records and flags potential conflicts for clinician review. It does not diagnose conditions, prescribe medicines, or replace professional medical judgment.

---

## 13. Demo Mode and Fallbacks

| Missing Key / Condition | Component Affected | Simulated / Fallback Behavior |
| :--- | :--- | :--- |
| No `PADDLEOCR_ACCESS_TOKEN` | Prescription OCR ([paddle_ocr.py](backend/app/services/paddle_ocr.py)) | `_demo_ocr_fallback` returns synthetic SSKM or Private Hospital prescription text based on filename keywords (`penicillin`/`amox`/`clash`, `diabetes`/`hba1c`, ASCII text containing `Diagnosis:`, or default viral fever text), tagged `paddleocr-demo-fallback`. |
| No `GROQ_API_KEY` | Structured Extraction ([groq_extractor.py](backend/app/services/groq_extractor.py)) | `_rule_based_extract` parses lines with regex rules for hospital, doctor, date, diagnosis, numbered medicines, tests, allergies, and follow-up. |
| No `GENIFFY_API_KEY` | Contextual Memory ([memory.py](backend/app/services/memory.py)) | Stores memory entries in `_LOCAL_MEMORY_STORE` (in-process Python dict synced with SQLite) and reports provider `carebridge-contextual-memory`. |
| Backend server unreachable | Frontend API client ([api.ts](frontend/services/api.ts)) | Catches network `TypeError` and falls back to `localStorage` (`carebridge_demo_fallback_v2`) pre-populated with Mr. Rahman (`CB-001`), supporting guest/demo login, visits, safety checks, briefings, memory, and simulated OCR verification. |

---

## 14. Tests, Future Work, and Team

### Tests
Backend integration tests live in [backend/tests/test_carebridge.py](backend/tests/test_carebridge.py) (3 test functions covering health/auth isolation, prescription upload/OCR/verification flow, and safety checks/briefing/memory deletion using isolated temporary SQLite databases).

```bash
cd backend
pytest
```

Frontend checks (linting and build):
```bash
cd frontend
npm run lint
npm run build
```

*(TODO: Add automated frontend unit/E2E tests and live-mocked HTTP tests for PaddleOCR, Groq, and Geniffy integrations.)*

### Future Work
- Multi-patient registration, salted password hashing (e.g., `bcrypt`/`argon2`), and expiring JWT/session tokens.
- Live Geniffy semantic query integration inside `retrieve_patient_memory` and persistent deletion flags in SQLite.
- Explicit upload consent notice before external OCR/LLM API calls, plus deleting uploaded files on `wipe_records=true`.
- Inline UI editing for existing visits (`PUT /visits/{visit_id}` is implemented in the backend) and Bengali localization of generated doctor briefings.
- Expanded drug-allergy cross-reactivity rules and standardized test synonym matching.

### Team
- **TODO:** Add team member names, roles, and contact/GitHub links for Studio1 Buildathon 2026.
- **TODO:** Add screenshots or a short demo video link once recorded.
