<a id="top"></a>

<div align="center">
  <img src="docs/readme-banner.jpg" width="100%">

  <h1>🩺 CareBridge</h1>
  <p><strong>Patient-controlled medical history, OCR prescription verification, and 30-second doctor briefings across hospitals.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Buildathon_2026-1A56DB?style=for-the-badge" alt="Buildathon 2026" />
    <img src="https://img.shields.io/badge/PS--01-Continuity_of_Care-0F766E?style=for-the-badge" alt="PS-01 Continuity of Care" />
    <a href="https://geniffy.ai/"><img src="https://img.shields.io/badge/Geniffy_SDK-6D28D9?style=for-the-badge" alt="Geniffy" /></a>
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" /></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.7" /></a>
    <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" /></a>
    <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12" /></a>
    <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" /></a>
    <a href="https://www.sqlalchemy.org/"><img src="https://img.shields.io/badge/SQLAlchemy-D71F00?style=for-the-badge&logo=sqlalchemy&logoColor=white" alt="SQLAlchemy" /></a>
    <a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" /></a>
    <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" /></a>
    <a href="https://docs.pydantic.dev/"><img src="https://img.shields.io/badge/Pydantic-E92063?style=for-the-badge&logo=pydantic&logoColor=white" alt="Pydantic" /></a>
    <a href="https://github.com/PaddlePaddle/PaddleOCR"><img src="https://img.shields.io/badge/PaddleOCR_SDK-0052CC?style=for-the-badge" alt="PaddleOCR" /></a>
    <a href="https://groq.com/"><img src="https://img.shields.io/badge/Groq-F55036?style=for-the-badge&logo=groq&logoColor=white" alt="Groq" /></a>
    <a href="https://www.brevo.com/"><img src="https://img.shields.io/badge/Brevo-0B996E?style=for-the-badge" alt="Brevo" /></a>
  </p>

  <p>
    <a href="#demo">Demo</a> ·
    <a href="#the-problem">The problem</a> ·
    <a href="#what-we-built">What we built</a> ·
    <a href="#how-geniffy-is-used">How Geniffy is used</a> ·
    <a href="#impact">Impact</a> ·
    <a href="#how-it-works">How it works</a> ·
    <a href="#project-structure">Project structure</a> ·
    <a href="#run-it-locally">Run it locally</a> ·
    <a href="#tech-stack">Tech stack</a> ·
    <a href="#team">Team</a> ·
    <a href="#submission-checklist">Submission checklist</a>
  </p>
</div>

---

<a id="demo"></a>

## Demo

| Item | Link / Details | Status |
| :--- | :--- | :--- |
| **Live App** | <a href = "https://care-bridge-three-eta.vercel.app">Care Bridge</a> | Online |
| **Pitch Slides** | <a href = "https://docs.google.com/presentation/d/1xLzK4EFAvXGCNb_adF2DyYNx8eTTt5hP/edit?usp=sharing&ouid=114851034774336581521&rtpof=true&sd=true">slides link</a>| Uploaded |
| **Local Demo Login (`DEMO_MODE=true`)** | **Continue as Guest** (`POST /auth/guest`) for seeded synthetic patient **Mr. Rahman (`CB-001`)**; or credentials `01711000001` / `carebridge` *(password login sends a Brevo email OTP via `POST /auth/enroll-email/start`)* | Working locally |

<!-- TODO: Add screenshots of the CareBridge Dashboard, Prescription Verification Modal, Doctor Briefing, and Alerts & Memory view -->

### Demo script

1. **Login (`DEMO_MODE=true`):** Start backend and frontend locally, open `http://localhost:3000`, and click **Continue as Guest** (`POST /auth/guest`) to load synthetic patient **Mr. Rahman (`CB-001`)** — or register a new test account on **Create Account** with the required consent checkbox checked.
2. **Save (Hospital A):** Open **Add Visit**, pick or type a hospital (for example, `SSKM Hospital`), and either upload a prescription image/PDF (`JPG`, `JPEG`, `PNG`, `PDF`) or enter a visit manually with allergy `penicillin drugs` and test `Blood test`. In the side-by-side **Verify Extracted Prescription** modal, review fields, check the patient confirmation box (`confirmed: true`), and click **Confirm & Save Visit** to store the record in the database and Geniffy.
3. **Return:** Open **Visit History** (`GET /visits`) to inspect the newest-first cross-hospital timeline and open **What do you remember?** (`GET /memory`) to view or search stored Geniffy memories.
4. **Retrieve (Hospital B):** Open **Doctor Briefing**, enter reason for visit (for example, `"Fever again"`), and click **Update** (`POST /visits/briefing`). CareBridge calls Geniffy `recall()` (`space.briefing(cue=...)`) and builds a `<100`-word briefing with active allergies listed first and recent tests shown, ready to print or export as `.txt`.
5. **Continue (Safety Alerts & Forget Me):** In **Add Visit**, enter `Amoxyclav 625 mg` and `Blood test` to trigger live **Allergy Clash** (`amoxyclav` vs `Penicillin`) and **Recent Test Found** (`30`-day lookback) alerts via `POST /visits/safety-check`. Afterward, optionally test **Forget Me** (`DELETE /patients/me`) to permanently delete the Geniffy space, database rows, sessions, and uploaded files.

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="the-problem"></a>

## The problem

Patients managing chronic conditions or repeat acute illnesses routinely move between government medical colleges, private hospitals, local clinics, and diagnostic labs without a shared record. Paper prescriptions get lost, damaged, or remain unreadable, and doctors in a new hospital only have a few minutes per consultation to uncover past diagnoses, drug allergies, active medicines, and recent tests.

**Who this hurts:**
- **Patients and families** carrying paper folders across hospitals, including bilingual (`English` / `বাংলা`) households who need clear visibility into what is stored about them.
- **Doctors and clinicians** who risk missing a drug-class allergy (such as `Amoxyclav` prescribed to a penicillin-allergic patient) or ordering duplicate diagnostic tests done days earlier.

| Area | Before CareBridge | With CareBridge |
| :--- | :--- | :--- |
| **Cross-Hospital Records** | Paper slips scattered across clinics and labs | Patient-owned visit timeline ordered newest-first in SQLite or PostgreSQL |
| **Prescription Capture** | Manual re-typing or hard-to-read handwriting | `PaddleOCRClient` + Groq Vision/text extraction gated by mandatory side-by-side patient confirmation |
| **Allergy & Test Safety** | Easy to miss drug-class allergies or repeat recent tests | Live `POST /visits/safety-check` alerts across 4 drug classes (`penicillin`, `sulfa`, `nsaid`, `cephalosporin`) and 30-day repeat tests |
| **Doctor Handover** | Patient tries to summarize months of care from memory | Sub-`100`-word Doctor Briefing combining verified DB records and Geniffy `recall()`, with print view and `.txt` export |
| **Privacy & Language** | English-only tools with opaque data retention | `EN \| বাংলা` UI toggle, consent-gated registration, Brevo email OTP login, `"What do you remember?"`, and full **Forget Me** erasure |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="what-we-built"></a>

## What we built

CareBridge is a full-stack Continuity of Care web application where patients control their cross-hospital medical history and verify every extracted prescription before it becomes part of their clinical memory.

| Capability | Status | What Is Implemented in Code |
| :--- | :--- | :--- |
| **Consent-Gated Signup & Two-Step Email OTP Auth** | Implemented | `POST /auth/register` requires `consent_accepted: true` and hashes passwords with `bcrypt`. Sign-in and registration send single-use 6-digit HMAC-SHA256 OTP codes via Brevo ([email_service.py](backend/app/services/email_service.py), [otp_service.py](backend/app/services/otp_service.py)) with sliding-window rate limits ([rate_limit.py](backend/app/services/rate_limit.py)). Guest login (`POST /auth/guest`) works when `DEMO_MODE=true`. |
| **Photo & PDF Prescription Extraction** | Implemented | Accepts `JPG`, `JPEG`, `PNG`, and `PDF` uploads up to `10 MB`, auto-orients and downscales photos to `1600px` ([paddle_ocr.py](backend/app/services/paddle_ocr.py)), extracts text via `PaddleOCRClient`, and structures JSON via Groq Vision (`GROQ_VISION_MODEL`) with fallback to `GROQ_MODEL` (`llama-3.3-70b-versatile`) or deterministic rules when `GROQ_API_KEY` is absent ([groq_extractor.py](backend/app/services/groq_extractor.py)). |
| **Patient Verification Gate** | Implemented | Shows original image/PDF, editable OCR draft text (with draft-only `POST /prescriptions/{document_id}/re-extract`), and editable structured fields. Missing fields or `"as written"` lines are flagged in `uncertain_fields` ([prescription_validator.py](backend/app/services/prescription_validator.py)). Nothing saves to DB or Geniffy until `confirmed: true` on `PUT /prescriptions/{document_id}/verify`. |
| **30-Second Doctor Briefing** | Implemented | Calls Geniffy `recall()` first, combines verified DB records and recalled notes, asks Groq to format a `<100`-word summary listing active allergies first, and falls back cleanly to a plain DB summary on Groq failure ([summary.py](backend/app/services/summary.py)). |
| **Allergy Clash & Repeat-Test Alerts** | Implemented | Rule-based safety check ([safety.py](backend/app/services/safety.py)) flags regional/brand spellings (e.g., `amoxyclav`, `co-amoxiclav`, `sulpha`) against recorded allergies and tests recorded within `30` days. |
| **Hospital Selector & Timeline** | Partial (`Planned` extensions) | Curated state/city selector covering `West Bengal` (Kolkata, Kalyani, Durgapur, Siliguri) plus Delhi, Mumbai, Bengaluru, Chennai, and Hyderabad ([hospital_dataset.py](backend/app/services/hospital_dataset.py)), plus manual hospital entry. **Planned:** live Overpass/Nominatim hospital lookup and map UI (env settings and `leaflet` package are unused), plus inline visit editing UI (`PUT /visits/{visit_id}` exists on backend only). |
| **Consent Toggle & Bilingual Briefings** | `Planned` | `EN \| বাংলা` UI translation works across components ([i18n.ts](frontend/lib/i18n.ts)). **Planned:** wiring the Settings memory toggle (`consent_given` in [ProfileSettingsView.tsx](frontend/components/ProfileSettingsView.tsx)) to backend `PatientUpdateRequest`/`consent_accepted` + checking `consent_accepted` inside [memory.py](backend/app/services/memory.py), and translating backend `DoctorBriefingOut` text into Bengali. |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="how-geniffy-is-used"></a>

## How Geniffy is used

CareBridge uses the official `geniffy` Python SDK (`>=0.8.0,<0.9.0`) in [backend/app/services/memory.py](backend/app/services/memory.py) alongside SQLite/PostgreSQL. Each authenticated patient gets one isolated Geniffy space named `user_patient-{patient_id}` via `patient_space_name(patient_id)` ([memory.py](backend/app/services/memory.py)), with `patient_id` resolved strictly server-side from the Bearer token in `get_current_patient` ([auth.py](backend/app/auth.py)).

| Step | What CareBridge Does | Exact Files & Functions |
| :--- | :--- | :--- |
| **Save** | `format_visit_note` builds a structured note (visit date, hospital, diagnosis, medicines, tests, allergies) and `remember_visit` / `remember_allergy` call `space.memories.add(messages=[...], external_id=..., said_at=...)` via `_get_client()` and `remember()`. Notes are written **only** after patient confirmation (`confirmed: true`) on prescription verification, visit creation, or allergy creation — never for unverified OCR drafts or on server restart. | [memory.py](backend/app/services/memory.py) (`patient_space_name`, `_get_client`, `remember`, `remember_visit`, `remember_allergy`, `format_visit_note`), [prescriptions.py](backend/app/routes/prescriptions.py) (`verify_prescription`), [visits.py](backend/app/routes/visits.py) (`create_visit`), [patients.py](backend/app/routes/patients.py) (`add_allergy`), [seed.py](backend/app/seed.py) (`seed_demo_data`) |
| **Return** | Opens the cross-hospital visit timeline and **"What do you remember?"** inspector (`GET /memory`), where `list_memories(patient_id, query)` calls `space.memories.list(limit=50)` or `space.search(q=..., limit=20)` so patients can view or search every memory in their space. | [memory.py](backend/app/services/memory.py) (`list_memories`), [routes/memory.py](backend/app/routes/memory.py) (`get_memory`), [MemoryView.tsx](frontend/components/MemoryView.tsx), [AlertsMemoryPanel.tsx](frontend/components/AlertsMemoryPanel.tsx) |
| **Retrieve** | When generating a Doctor Briefing (`POST /visits/briefing`), `generate_doctor_briefing` calls `recall(patient_id, reason_for_visit)` -> `space.briefing(cue=...)` first, combining recalled context with verified database records into a `<100`-word handover summary. | [memory.py](backend/app/services/memory.py) (`recall`), [summary.py](backend/app/services/summary.py) (`generate_doctor_briefing`), [visits.py](backend/app/routes/visits.py) (`create_doctor_briefing`) |
| **Continue** | Supports follow-up care at a new hospital with live safety alerts (`POST /visits/safety-check`), visit updates, corrections, and full erasure:<br>• **Correct:** On stopped/removed medicines (`PUT /visits/{visit_id}`), visit deletion (`DELETE /visits/{visit_id}`), or allergy updates/deletions (`POST`/`DELETE /patients/me/allergies`), CareBridge calls `correct_matching_memories` -> `space.memories.list(limit=50)` + `space.memories.correct(int(mem.id), correction_text)` and `delete_source` -> `space.sources.delete(external_id=...)`. *(Limitation / Planned: changing only a medicine's dose without removing its name re-adds `visit-{visit_id}` without calling `memories.correct()`.)*<br>• **Forget (`Forget Me`):** `DELETE /patients/me` and `DELETE /memory?wipe_records=true` run `forget_patient_completely`, calling `forget(patient_id)` -> `client.forget_space(f"user_patient-{patient_id}")` and removing uploaded files, `PrescriptionDocument`, `Allergy`, `Visit`/`Medicine`/`MedicalTest`, OTPs, enrollment sessions, auth sessions, and the `Patient` row (`wipe_records=false` calls `forget(patient_id)` only). | [visits.py](backend/app/routes/visits.py) (`safety_check`, `update_visit`, `delete_visit`), [safety.py](backend/app/services/safety.py) (`run_safety_checks`), [memory.py](backend/app/services/memory.py) (`correct_matching_memories`, `delete_source`, `update_visit_memory`, `delete_visit_memory`, `update_allergy_memory`, `delete_allergy_memory`, `forget`), [patients.py](backend/app/routes/patients.py) (`add_allergy`, `delete_allergy`, `forget_patient_completely`, `forget_me`), [routes/memory.py](backend/app/routes/memory.py) (`forget_memory`) |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="impact"></a>

## Impact

- **Faster clinician handovers:** Condenses multi-hospital visits, active diagnoses, recent tests, and active allergies into a structured `<100`-word **Doctor Briefing** with print and `.txt` export.
- **Safer prescribing across hospitals:** Flags drug-class allergy clashes (for example, `Amoxyclav` against a recorded `Penicillin` allergy) and tests done within the last `30` days before a new prescription is finalized.
- **Human-verified AI extraction:** Reduces manual typing of paper prescriptions using `PaddleOCRClient` + Groq while preventing unconfirmed OCR errors from entering medical records via the side-by-side verification checkbox.
- **Patient ownership & transparency:** Bilingual `EN | বাংলা` UI, searchable `"What do you remember?"` inspection, and one-action **Forget Me** erasure across database tables, local uploads, and Geniffy memory.

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="how-it-works"></a>

## How it works

```mermaid
flowchart LR
    UI["Next.js 15 Frontend<br/>React 19 + TypeScript (EN / বাংলা)"] -->|Bearer Token + JSON / Multipart| API["FastAPI Backend<br/>Port 8000"]

    subgraph Services["Backend Services (backend/app/services/)"]
        AUTH["auth.py + otp_service.py<br/>bcrypt + HMAC-SHA256 OTP"]
        OCR["paddle_ocr.py<br/>Resize 1600px + PaddleOCRClient"]
        EXT["groq_extractor.py<br/>Groq Vision / Text + Rules"]
        VAL["prescription_validator.py<br/>Uncertainty Flagging"]
        SAF["safety.py<br/>Drug-Class &amp; 30-Day Checks"]
        SUM["summary.py<br/>recall() + &lt;100-Word Briefing"]
        MEM["memory.py<br/>Geniffy SDK Service"]
        HOS["hospital_provider.py<br/>Curated Demo Dataset"]
    end

    API --> AUTH
    AUTH -->|BREVO_API_KEY| BREVO["Brevo Email API"]
    API --> OCR
    OCR -->|PADDLEOCR_ACCESS_TOKEN| PADDLE["PaddleOCR Official SDK"]
    OCR --> EXT
    EXT -->|GROQ_API_KEY| GROQ["Groq Chat API"]
    VAL -->|confirmed = true| DB[("SQLite / PostgreSQL<br/>(Neon via psycopg)")]
    API --> HOS
    HOS --> DB
    API --> SAF
    SAF --> DB
    API --> SUM
    SUM --> DB
    SUM --> MEM
    SUM -->|Groq fallback| DB
    DB --> MEM
    MEM -->|GENIFFY_API_KEY| GEN["Geniffy SDK<br/>Space: user_patient-&lt;id&gt;"]

    style UI fill:#1A56DB,stroke:#1E3A8A,color:#FFFFFF
    style API fill:#0F766E,stroke:#115E59,color:#FFFFFF
    style DB fill:#003B57,stroke:#082F49,color:#FFFFFF
    style PADDLE fill:#0052CC,stroke:#1E3A8A,color:#FFFFFF
    style GROQ fill:#D97706,stroke:#92400E,color:#FFFFFF
    style GEN fill:#6D28D9,stroke:#4C1D95,color:#FFFFFF
    style BREVO fill:#0B996E,stroke:#065F46,color:#FFFFFF
```

1. **Authenticate:** Users register with consent (`consent_accepted: true`), verify a 6-digit email OTP sent through Brevo (`otp_service.py` + `email_service.py`), or click **Continue as Guest** when `DEMO_MODE=true`. Every protected route resolves `patient_id` from the session token (`get_current_patient`).
2. **Upload & Verify:** Prescription photos/PDFs are resized up to `1600px`, read via `PaddleOCRClient`, structured by Groq Vision (`GROQ_VISION_MODEL`) with fallback to `GROQ_MODEL` or `_rule_based_extract()`, and checked for uncertainty (`prescription_validator.py`) before requiring patient confirmation (`confirmed: true`).
3. **Sync Memory:** Confirmed visits and allergies persist to SQLite or PostgreSQL (`DATABASE_URL`) and sync to the patient's isolated Geniffy space `user_patient-{patient_id}`.
4. **Brief, Alert & Forget:** At a new hospital, `generate_doctor_briefing` recalls Geniffy notes with `space.briefing(cue=...)`, `safety.py` checks candidate medicines and tests for allergy clashes or 30-day repeats, and **Forget Me** wipes both Geniffy and local storage.

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="project-structure"></a>

## Project structure

```text
Care-Bridge/
├── docs/
│   └── readme-banner.jpg               # README header banner
├── backend/
│   ├── .env.example                    # Backend environment variable template
│   ├── requirements.txt                # Python 3.12 backend dependencies
│   ├── app/
│   │   ├── main.py                     # FastAPI app, CORS, lifespan migration + demo seed
│   │   ├── config.py                   # pydantic-settings configuration & key checks
│   │   ├── database.py                 # SQLAlchemy engine, Neon psycopg URL normalizer, migration
│   │   ├── models.py                   # Patient, Visit, Medicine, MedicalTest, Allergy, OTP & document tables
│   │   ├── schemas.py                  # Pydantic request/response schemas
│   │   ├── auth.py                     # bcrypt password helpers, session tokens & get_current_patient
│   │   ├── seed.py                     # Synthetic demo patient CB-001 seeder (DEMO_MODE=true)
│   │   ├── routes/
│   │   │   ├── health.py               # GET /health
│   │   │   ├── patients.py             # Auth, email OTP, profile, allergies, Forget Me
│   │   │   ├── visits.py               # Visits CRUD, /visits/briefing, /visits/safety-check
│   │   │   ├── prescriptions.py        # Upload, OCR/Groq process, draft re-extract, file serve, verify
│   │   │   ├── memory.py               # GET /memory & DELETE /memory
│   │   │   └── hospitals.py            # /api/hospitals/cities, list, search, select
│   │   └── services/
│   │       ├── memory.py               # Geniffy SDK wrapper (remember, recall, list, correct, forget)
│   │       ├── summary.py              # Doctor briefing generator + Groq/plain summary fallback
│   │       ├── safety.py               # Drug-class allergy clash & 30-day repeat-test rules
│   │       ├── paddle_ocr.py           # File validation, 1600px resize & PaddleOCRClient wrapper
│   │       ├── groq_extractor.py       # Groq Vision/text extraction & rule-based fallback
│   │       ├── prescription_validator.py # Uncertainty flagging before patient verification
│   │       ├── email_service.py        # Brevo transactional OTP email sender
│   │       ├── otp_service.py          # 6-digit HMAC-SHA256 OTP creation & verification
│   │       ├── rate_limit.py           # In-memory sliding-window rate limiter
│   │       ├── hospital_dataset.py     # Curated demo hospital list
│   │       └── hospital_provider.py    # Hospital filter & city helper
│   └── tests/
│       ├── test_carebridge.py          # API & workflow integration tests (mocked external services)
│       └── test_database.py            # SQLite/PostgreSQL URL normalization tests
└── frontend/
    ├── package.json                    # Next.js 15 / React 19 / Tailwind CSS 4 config
    ├── app/
    │   ├── layout.tsx                  # Root layout & fonts
    │   ├── globals.css                 # Tailwind 4 & print stylesheet
    │   └── page.tsx                    # Single-page dashboard router & state
    ├── components/                     # UI views (Login, Dashboard, AddVisit, PrescriptionVerifyModal,
    │                                   # DoctorBriefing, VisitHistory, Memory, AlertsMemory, Hospitals, ProfileSettings)
    ├── lib/i18n.ts                     # English / বাংলা UI dictionary
    ├── services/api.ts                 # Fetch client for FastAPI backend
    └── types/carebridge.ts             # Shared TypeScript interfaces
```

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="run-it-locally"></a>

## Run it locally

> **Python 3.12 Required:** `paddleocr>=3.8.0,<3.9.0` and `numpy>=1.24,<2.4` in [backend/requirements.txt](backend/requirements.txt) require **Python 3.12** (verified with `Python 3.12.10`). Python 3.13+ or Windows Store stubs may fail during `pip install`.

### 1. Backend (FastAPI)

<details>
<summary>Windows (PowerShell)</summary>

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Edit backend/.env with your keys/placeholders and optional DEMO_MODE=true
uvicorn app.main:app --reload --port 8000
```

</details>

<details>
<summary>macOS / Linux (Bash)</summary>

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env with your keys/placeholders and optional DEMO_MODE=true
uvicorn app.main:app --reload --port 8000
```

</details>

- Backend API runs at `http://localhost:8000` (interactive docs at `http://localhost:8000/docs`).
- On startup, `migrate_database(engine)` initializes tables and `seed_demo_data(db)` seeds synthetic patient `CB-001` if `DEMO_MODE=true` and `patients` is empty.

### 2. Frontend (Next.js) — Windows & macOS/Linux

```bash
cd frontend
npm install
npm run dev
```

- Frontend runs at `http://localhost:3000`.
- If the backend runs on a non-default host/port, create `frontend/.env.local` with `NEXT_PUBLIC_API_URL=http://localhost:8000`.

### 3. Tests & Frontend Build

```bash
# Backend tests (install pytest separately; it is not in backend/requirements.txt)
cd backend
pip install pytest
pytest -v

# Frontend typecheck & production build
cd ../frontend
npx tsc --noEmit
npm run build
```

### 4. Environment Variables (Placeholders Only)

All backend variables are read by [backend/app/config.py](backend/app/config.py) from `backend/.env` (created from [backend/.env.example](backend/.env.example)). Never commit `.env`.

| Variable | Placeholder / Default | Purpose | Required / Optional |
| :--- | :--- | :--- | :--- |
| `GENIFFY_API_KEY` | `your_geniffy_api_key` | API key for `Geniffy(api_key=...)` memory spaces | Required for visit save, briefing, memory, and Forget Me |
| `GROQ_API_KEY` | `your_groq_api_key` | API key for Groq prescription extraction and briefing formatting | Optional (falls back to `_rule_based_extract()` & plain DB summary) |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Current Groq text model used for structuring JSON and `<100`-word briefings | Optional |
| `GROQ_VISION_MODEL` | `qwen/qwen3.8-27b` | Groq multimodal model used first on `JPG`/`PNG` prescriptions (falls back to `GROQ_MODEL` on HTTP failure) | Optional |
| `PADDLEOCR_ACCESS_TOKEN` | `your_paddleocr_token` | Token for `PaddleOCRClient(token=...)` OCR extraction | Required for `POST /prescriptions/{id}/process` |
| `BREVO_API_KEY` | `your_brevo_api_key` | Brevo transactional email API key (`https://api.brevo.com/v3/smtp/email`) | Required for `/auth/register`, `/auth/login`, `/auth/enroll-email/start`, `/auth/resend-login-otp` |
| `BREVO_SENDER_EMAIL` | `your_verified_sender@example.com` | Verified sender email address for Brevo OTP emails | Required when sending OTP emails |
| `BREVO_SENDER_NAME` | `CareBridge` | Display name on Brevo OTP emails | Optional |
| `DATABASE_URL` | `sqlite:///./carebridge.db` | SQLAlchemy DB URL; `postgres://` or `postgresql://` (e.g. Neon) auto-converts to `postgresql+psycopg://` | Optional (defaults to SQLite) |
| `DEMO_MODE` | `false` | Set `true` to seed `CB-001` on empty DB and enable `POST /auth/guest` + `DEMO_PATIENT_TOKEN` | Optional |
| `DEMO_PATIENT_TOKEN` | `carebridge-demo-token-cb001` | Static Bearer token accepted only when `DEMO_MODE=true` | Optional |
| `OTP_HMAC_SECRET` | `change-this-to-a-long-random-secret` | Secret for HMAC-SHA256 OTP hashes (uses ephemeral per-process secret if blank) | Optional |
| `OTP_EXPIRY_SECONDS` / `OTP_MAX_ATTEMPTS` / `OTP_RESEND_COOLDOWN_SECONDS` | `300` / `5` / `60` | Email OTP expiration, max wrong attempts, and resend cooldown | Optional |
| `RATE_LIMIT_WINDOW_SECONDS` / `RATE_LIMIT_MAX_REQUESTS` | `900` / `10` | In-memory sliding-window auth/OTP rate limit | Optional |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated CORS origins | Optional |
| `MAX_UPLOAD_SIZE_MB` / `UPLOAD_DIR` | `10` / `backend/uploads` | Max upload size and local storage path | Optional |
| `HOSPITAL_PROVIDER` / `OVERPASS_API_URL` / `NOMINATIM_API_URL` | `overpass` / OSM URLs | Unused legacy keys in `.env.example` (current provider serves `hospital_dataset.py`) | Optional (unused) |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Frontend base API URL in `frontend/.env.local` | Optional |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="tech-stack"></a>

## Tech stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js `^15.1.6`, React `^19.0.0`, TypeScript `^5.7.3` | Responsive SPA dashboard, OTP auth UI, OCR verification modal, timeline, and briefing view |
| **Styling & Icons** | Tailwind CSS `^4.0.0`, `lucide-react` (`^0.469.0`) | Clinical light theme, print styles, and iconography *(note: `leaflet` is in `package.json` but currently unused)* |
| **Backend API** | FastAPI `>=0.115.0`, Uvicorn `>=0.32.0`, Pydantic `>=2.9.0`, `pydantic-settings` `>=2.6.0` | REST endpoints, schema validation, CORS, and rate limiting |
| **Database** | SQLAlchemy `>=2.0.36`, SQLite, `psycopg[binary]>=3.2.0` | Persistent visit, allergy, prescription document, and session storage (SQLite or PostgreSQL/Neon) |
| **Auth & Email** | `bcrypt>=4.0.0`, HMAC-SHA256 OTP (`otp_service.py`), Brevo API (`httpx>=0.27.2`) | Password hashing, 6-digit email OTP verification, and Bearer session tokens |
| **OCR & AI Structuring** | `paddleocr>=3.8.0,<3.9.0`, `numpy>=1.24,<2.4`, Pillow `>=10.4.0`, Groq API | Image orientation/resizing (`1600px`), OCR text extraction, and JSON field structuring |
| **Memory Layer** | `geniffy>=0.8.0,<0.9.0` | Isolated per-patient contextual memory (`remember`, `recall`, `list`/`search`, `correct`, `forget`) |
| **Tests** | `pytest` *(install separately)*, FastAPI `TestClient` | Backend test suite mocking external services |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="team"></a>

## Team

| Name | GitHub |
| :--- | :--- |
| **Sunith Konar** | [@sunithkonar5-a11y](https://github.com/sunithkonar5-a11y) |
| **Barun Dinda** | [@Professor-minecraft](https://github.com/Professor-minecraft) |
<!-- TODO: Add any additional Studio1 Buildathon 2026 team members and exact roles -->

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="submission-checklist"></a>

## Submission checklist

- [x] One Geniffy memory space per authenticated patient (`user_patient-{patient_id}`)
- [x] Consent-gated registration (`POST /auth/register`) + Brevo 6-digit email OTP verification
- [x] Patient verification gate (`confirmed: true`) before saving OCR prescriptions to DB or Geniffy
- [x] `<100`-word Doctor Briefing using Geniffy `recall()` + allergies listed first + print / `.txt` export
- [x] Rule-based allergy clash and 30-day repeat-test alerts (`POST /visits/safety-check`)
- [x] `Forget Me` complete erasure (`DELETE /patients/me`) + Geniffy correction on removed medicines/allergies
- [ ] `TODO` — Wire Settings consent toggle (`consent_given`) to backend `consent_accepted`, enforce consent in `memory.py`, and trigger `memories.correct()` on dose-only edits *(planned)*
- [ ] `TODO` — Record and add 3-minute walkthrough demo video link
- [ ] `TODO` — Add live deployment URL, screenshots, and pitch slides link
- [ ] `TODO` — Fill remaining team roles / GitHub handles in the Team table

<p align="right"><a href="#top">Back to top</a></p>

---

<div align="center">
  <p><strong>CareBridge · Studio1 Buildathon 2026 (PS-01: Continuity of Care Across Hospitals)</strong></p>
  <p><em>Prototype disclaimer: Use synthetic test data only (such as <code>CB-001</code>) — do not upload real patient PHI. CareBridge organizes patient-verified records for clinician review and does not provide medical advice, diagnosis, or prescriptions.</em></p>
  <p><a href="#top">Back to top</a></p>
</div>
