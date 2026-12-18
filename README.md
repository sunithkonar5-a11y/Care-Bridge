<a id="top"></a>

<div align="center">
  <h1>🩺 CareBridge</h1>
  <p><strong>A patient-controlled medical history, OCR prescription verification, and 30-second doctor briefing app that keeps care continuous across hospitals.</strong></p>
  <p><code>Buildathon 2026 · PS-01 · Healthcare Track (Continuity of Care Across Hospitals)</code></p>

  <p>
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" /></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /></a>
    <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" /></a>
    <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12" /></a>
    <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" /></a>
    <a href="https://www.sqlalchemy.org/"><img src="https://img.shields.io/badge/SQLAlchemy-D71F00?style=for-the-badge&logo=sqlalchemy&logoColor=white" alt="SQLAlchemy" /></a>
    <a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" /></a>
    <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" /></a>
    <a href="https://docs.pydantic.dev/"><img src="https://img.shields.io/badge/Pydantic-E92063?style=for-the-badge&logo=pydantic&logoColor=white" alt="Pydantic" /></a>
    <a href="https://github.com/PaddlePaddle/PaddleOCR"><img src="https://img.shields.io/badge/PaddleOCR_SDK-0052CC?style=for-the-badge" alt="PaddleOCR" /></a>
    <a href="https://groq.com/"><img src="https://img.shields.io/badge/Groq-F55036?style=for-the-badge&logo=groq&logoColor=white" alt="Groq" /></a>
    <a href="https://geniffy.ai/"><img src="https://img.shields.io/badge/Geniffy_SDK-6D28D9?style=for-the-badge" alt="Geniffy" /></a>
    <a href="https://www.brevo.com/"><img src="https://img.shields.io/badge/Brevo-0B996E?style=for-the-badge" alt="Brevo" /></a>
  </p>

  <p>
    <a href="#problem"><img src="https://img.shields.io/badge/Problem-334155?style=for-the-badge" alt="Jump to Problem" /></a>
    <a href="#demo"><img src="https://img.shields.io/badge/Demo-1A56DB?style=for-the-badge" alt="Jump to Demo" /></a>
    <a href="#architecture"><img src="https://img.shields.io/badge/Architecture-0891B2?style=for-the-badge" alt="Jump to Architecture" /></a>
    <a href="#geniffy"><img src="https://img.shields.io/badge/Geniffy-6D28D9?style=for-the-badge" alt="Jump to Geniffy" /></a>
    <a href="#setup"><img src="https://img.shields.io/badge/Setup-16A34A?style=for-the-badge" alt="Jump to Setup" /></a>
    <a href="#env"><img src="https://img.shields.io/badge/Env_Vars-0F766E?style=for-the-badge" alt="Jump to Environment Variables" /></a>
    <a href="#api"><img src="https://img.shields.io/badge/API-D97706?style=for-the-badge" alt="Jump to API" /></a>
    <a href="#troubleshooting"><img src="https://img.shields.io/badge/Troubleshooting-B45309?style=for-the-badge" alt="Jump to Troubleshooting" /></a>
    <a href="#team"><img src="https://img.shields.io/badge/Team-475569?style=for-the-badge" alt="Jump to Team" /></a>
  </p>
</div>

<!-- TODO: Add hero screenshot of the CareBridge Dashboard and Doctor Briefing view -->

---

<a id="problem"></a>

## Problem & Before vs With CareBridge

**The problem:** Patients often visit multiple public hospitals, private clinics, and diagnostic labs without a shared medical record. Paper prescriptions get lost or are hard to read, and doctors in a new hospital have only a few minutes to uncover past diagnoses, drug allergies, active medicines, and recent tests.

**Who it hurts:**
- **Patients and families** managing chronic illnesses (such as diabetes or hypertension) or repeat acute visits across hospitals, including bilingual (`English` / `বাংলা`) households.
- **Doctors and clinicians** who must make safe prescribing decisions quickly without seeing prior allergy warnings or recent test results.

| Area | Before CareBridge | With CareBridge |
| :--- | :--- | :--- |
| **Hospital Records** | Paper prescriptions scattered across hospitals and labs | Patient-owned timeline across hospitals stored in SQLite or PostgreSQL |
| **Prescription Entry** | Manual re-typing or unreadable handwriting | `PaddleOCRClient` SDK + Groq Vision/text extraction with a mandatory verification gate |
| **Allergy & Test Safety** | Missed drug-class allergies or duplicate blood tests | Live checks for drug-class allergy clashes (e.g., `Amoxyclav` vs `"penicillin drugs"`) and tests recorded in the last `30` days |
| **Doctor Handover** | Patient tries to recall months of visits and doses from memory | Under-`100`-word Doctor Briefing combining verified SQLite/PostgreSQL records and Geniffy `recall()` |
| **Privacy & Language** | English-only forms with no way to erase memory | `EN \| বাংলা` UI toggle, email OTP two-step auth, `"What do you remember?"` viewer, and full **Forget Me** deletion |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="features"></a>

## Key Features

<table>
  <thead>
    <tr>
      <th>Feature</th>
      <th>Current Status &amp; Behavior</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Consent-Gated Signup &amp; Email OTP Auth</strong></td>
      <td><code>POST /auth/register</code> requires <code>consent_accepted: true</code>, hashes passwords with <code>bcrypt</code>, and verifies 6-digit HMAC-SHA256 OTP codes sent via Brevo (<code>POST /auth/verify-login-otp</code>) with sliding-window rate limits. Legacy accounts without a verified email enroll via <code>POST /auth/enroll-email/start</code>.</td>
    </tr>
    <tr>
      <td><strong>Photo &amp; PDF Prescription Extraction</strong></td>
      <td>Accepts <code>JPG</code>, <code>JPEG</code>, <code>PNG</code>, and <code>PDF</code> uploads (up to <code>10 MB</code>), auto-orients and downscales photos to <code>1600px</code>, reads text via <code>PaddleOCRClient</code>, and structures JSON via Groq Vision (<code>GROQ_VISION_MODEL</code>) with fallback to Groq text (<code>llama-3.3-70b-versatile</code>).</td>
    </tr>
    <tr>
      <td><strong>Side-by-Side Verification Gate</strong></td>
      <td>Shows the uploaded prescription, editable OCR draft text (with draft-only <code>POST /prescriptions/{id}/re-extract</code>), and editable structured fields. Flags missing/uncertain fields and blocks saving unless <code>confirmed: true</code>.</td>
    </tr>
    <tr>
      <td><strong>30-Second Doctor Briefing</strong></td>
      <td>Calls Geniffy <code>recall()</code> first, combines verified DB records and recalled notes, asks Groq for a sub-<code>100</code>-word summary listing allergies first, and falls back to a plain DB summary if Groq fails. Includes print view and <code>.txt</code> export.</td>
    </tr>
    <tr>
      <td><strong>Allergy Clash &amp; Repeat-Test Alerts</strong></td>
      <td>Rule-based matching across four drug-class synonym groups (<code>penicillin</code>, <code>sulfa</code>, <code>nsaid</code>, <code>cephalosporin</code>) plus token matching, and flags tests recorded within <code>30</code> days.</td>
    </tr>
    <tr>
      <td><strong>Hospital Directory &amp; Visit Timeline</strong></td>
      <td>Curated state/city hospital selector (<code>West Bengal</code> cities Kolkata, Kalyani, Durgapur, Siliguri plus Delhi, Mumbai, Bengaluru, Chennai, Hyderabad) and manual entry. <em>Planned:</em> live Overpass/Nominatim lookup and inline visit editing in the UI (<code>PUT /visits/{visit_id}</code> exists on the backend).</td>
    </tr>
    <tr>
      <td><strong>Bilingual UI &amp; Memory Controls</strong></td>
      <td>Full <code>EN | বাংলা</code> interface translation, <code>"What do you remember?"</code> search view (<code>GET /memory</code>), and complete <strong>Forget Me</strong> erasure (<code>DELETE /patients/me</code>). <em>Planned:</em> backend consent toggle wiring (UI toggle currently sends <code>consent_given</code> while backend schema stores <code>consent_accepted</code>) and Bengali briefing output.</td>
    </tr>
  </tbody>
</table>

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="demo"></a>

## 🎬 3-Minute Demo Flow

Set `DEMO_MODE=true` in `backend/.env` to seed synthetic patient **Mr. Rahman (`CB-001`)** on an empty database and enable guest sign-in.

- **Fastest demo sign-in:** Click **Continue as Guest** (`POST /auth/guest`).
- **Password + OTP sign-in:** Sign in with `01711000001` / `carebridge` (requires `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` to enroll and verify an email OTP on first login), or register a new test account on the **Create Account** tab.

<!-- TODO: Add 3-minute walkthrough demo video link or animated GIF -->

```mermaid
flowchart LR
    S(["1. SAVE<br/>Hospital A prescription upload<br/>Verify OCR fields and confirm"])
    R(["2. RETURN<br/>Browse cross-hospital timeline<br/>Check What do you remember?"])
    T(["3. RETRIEVE<br/>Doctor Briefing at Hospital B<br/>Briefing recalls allergy and tests"])
    C(["4. CONTINUE<br/>Flag Amoxyclav clash or repeat test<br/>Update visit or run Forget Me"])

    S --> R --> T --> C

    style S fill:#1A56DB,stroke:#1E3A8A,color:#FFFFFF
    style R fill:#0891B2,stroke:#155E75,color:#FFFFFF
    style T fill:#16A34A,stroke:#14532D,color:#FFFFFF
    style C fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF
```

1. **Save (Hospital A):** Open **Add Visit**, choose or enter a hospital, and upload a prescription image or PDF (or enter a visit manually with allergy `penicillin drugs` and test `Blood test`). Review the side-by-side **Verify Extracted Prescription** modal, check the confirmation box, and click **Confirm & Save Visit** to persist to DB and Geniffy.
2. **Return:** Open **Visit History** to inspect cross-hospital visits (`Cross-Hospital Transfer` badges) or open **What do you remember?** (`GET /memory`) to inspect stored memories.
3. **Retrieve (Hospital B):** Open **Doctor Briefing**, enter reason for visit (e.g. `"Fever again"`), and click **Update**. Confirm the `<100`-word briefing surfaces the recorded allergy and recent `Blood test`, then print or export `.txt`.
4. **Continue:** Enter a clashing medicine such as `Amoxyclav 625 mg` and `Blood test` in **Add Visit** to trigger live **Allergy Clash** and **30-day Repeat Test** alerts. Delete a visit or use **Forget Me** (`DELETE /patients/me`) to wipe all records and the Geniffy space.

<!-- TODO: Add screenshots of the Verification Modal, Doctor Briefing, and Alerts & Memory view -->

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="architecture"></a>

## 🏗️ Architecture

```mermaid
flowchart LR
    UI["Next.js 15 Frontend<br/>React 19 + TypeScript"] -->|Bearer Token + JSON / Multipart| API["FastAPI Backend<br/>Port 8000"]

    subgraph Services["Backend Services (backend/app/services/)"]
        AUTH["auth.py + otp_service.py<br/>bcrypt + Brevo OTP"]
        OCR["paddle_ocr.py<br/>Image Resize + PaddleOCRClient"]
        EXT["groq_extractor.py<br/>Groq Vision / Text + Rules"]
        VAL["prescription_validator.py<br/>Uncertainty Flagging"]
        SAF["safety.py<br/>Allergy &amp; Repeat-Test Rules"]
        SUM["summary.py<br/>recall() + Groq / Plain Fallback"]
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
    SUM -->|Groq failure fallback| DB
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

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="geniffy"></a>

## 🧠 How Geniffy Is Used

CareBridge uses the official `geniffy` Python SDK (`>=0.8.0,<0.9.0`) inside [backend/app/services/memory.py](backend/app/services/memory.py) alongside SQLite/PostgreSQL.

| Operation | What Happens | Exact Files &amp; Functions |
| :--- | :--- | :--- |
| **One Space Per Patient** | Every patient gets an isolated space named `user_patient-{patient_id}` via `patient_space_name(patient_id)`. Patient ID is resolved strictly from the Bearer session token in `get_current_patient`. | [memory.py](backend/app/services/memory.py) (`patient_space_name`, `_get_client`), [auth.py](backend/app/auth.py) (`get_current_patient`) |
| **What Is Saved (`remember`)** | `format_visit_note` builds a structured note (date, hospital, diagnosis, medicines, tests, allergies) and `remember_visit` / `remember_allergy` call `space.memories.add(messages=[...], external_id=..., said_at=...)`. Called **only** after patient confirmation (`confirmed: true`) on prescription verify, visit creation, or allergy creation—never on unverified OCR drafts or restarts. | [memory.py](backend/app/services/memory.py) (`remember`, `remember_visit`, `remember_allergy`, `format_visit_note`), [prescriptions.py](backend/app/routes/prescriptions.py) (`verify_prescription`), [visits.py](backend/app/routes/visits.py) (`create_visit`), [patients.py](backend/app/routes/patients.py) (`add_allergy`), [seed.py](backend/app/seed.py) (`seed_demo_data`) |
| **When It Is Recalled (`recall` / `list`)** | 1) **Doctor Briefing:** `generate_doctor_briefing` calls `recall(patient_id, reason_for_visit)` -&gt; `space.briefing(cue=...)` before formatting the `<100`-word summary. 2) **"What do you remember?" view:** `GET /memory` calls `list_memories(patient_id, query)` -&gt; `space.memories.list(limit=50)` or `space.search(q=..., limit=20)`. | [memory.py](backend/app/services/memory.py) (`recall`, `list_memories`), [summary.py](backend/app/services/summary.py) (`generate_doctor_briefing`), [routes/memory.py](backend/app/routes/memory.py) (`get_memory`), [MemoryView.tsx](frontend/components/MemoryView.tsx), [AlertsMemoryPanel.tsx](frontend/components/AlertsMemoryPanel.tsx) |
| **Correction** | When a medicine is removed on `PUT /visits/{visit_id}`, a visit is deleted (`DELETE /visits/{visit_id}`), or an allergy is updated/deleted, CareBridge calls `correct_matching_memories` -&gt; `space.memories.list(limit=50)` + `space.memories.correct(int(mem.id), correction_text)` and `delete_source` -&gt; `space.sources.delete(external_id=...)`. *(Limitation: changing only a medicine's dose without removing its name re-adds the visit source without calling `memories.correct()`, and the UI has no inline edit-visit form yet.)* | [memory.py](backend/app/services/memory.py) (`correct_matching_memories`, `update_visit_memory`, `delete_visit_memory`, `update_allergy_memory`, `delete_allergy_memory`, `delete_source`), [visits.py](backend/app/routes/visits.py) (`update_visit`, `delete_visit`), [patients.py](backend/app/routes/patients.py) (`add_allergy`, `delete_allergy`) |
| **Deletion (`forget`)** | `DELETE /patients/me` and `DELETE /memory?wipe_records=true` run `forget_patient_completely`, which calls `forget(patient_id)` -&gt; `client.forget_space(f"user_patient-{patient_id}")` and removes uploaded files, `PrescriptionDocument`, `Allergy`, `Visit`/`Medicine`/`MedicalTest`, OTPs, sessions, and the `Patient` row. `DELETE /memory?wipe_records=false` calls `forget(patient_id)` only. | [memory.py](backend/app/services/memory.py) (`forget`), [patients.py](backend/app/routes/patients.py) (`forget_patient_completely`, `forget_me`), [routes/memory.py](backend/app/routes/memory.py) (`forget_memory`) |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="tech-stack"></a>

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js `^15.1.6`, React `^19.0.0`, TypeScript `^5.7.3` | Responsive SPA dashboard, OTP login/register, OCR verification modal, timeline, and briefing view |
| **Styling &amp; Icons** | Tailwind CSS `^4.0.0`, `lucide-react` (`^0.469.0`) | Clinical light palette (`#FAF9F6` canvas, `#0F4C81` navy, `#0F766E` teal), print styles, and icons *(Note: `leaflet` is listed in `package.json` but currently unused)* |
| **Backend API** | FastAPI `>=0.115.0`, Uvicorn `>=0.32.0`, Pydantic `>=2.9.0`, `pydantic-settings` `>=2.6.0` | REST endpoints, schema validation, CORS, and sliding-window rate limiting |
| **Database** | SQLAlchemy `>=2.0.36`, SQLite (`carebridge.db`), `psycopg[binary]>=3.2.0` | Persistent storage on local SQLite or PostgreSQL (such as Neon) |
| **Auth &amp; Email** | `bcrypt>=4.0.0`, HMAC-SHA256 OTP (`otp_service.py`), Brevo API (`httpx`) | Password hashing, 6-digit email verification challenges, and bearer sessions |
| **OCR &amp; Extraction** | `paddleocr>=3.8.0,<3.9.0`, `numpy>=1.24,<2.4`, Pillow `>=10.4.0`, Groq API | Image resizing, OCR text recognition, and structured JSON extraction |
| **Contextual Memory** | `geniffy>=0.8.0,<0.9.0` | Isolated per-patient memory space (`remember`, `recall`, `list`/`search`, `correct`, `forget`) |
| **Tests** | `pytest` *(install separately; not in `requirements.txt`)*, FastAPI `TestClient` | Backend integration tests with mocked external services |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="setup"></a>

## Setup (Windows &amp; macOS/Linux)

> **Python 3.12 Required:** `paddleocr>=3.8.0,<3.9.0` requires **Python 3.12** (tested with Python `3.12.10`). Newer Python versions (3.13+) or Windows Store `python` stubs may fail during dependency installation.

<details>
<summary>Backend Setup — Windows (PowerShell)</summary>

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Edit backend/.env to add PADDLEOCR_ACCESS_TOKEN, GROQ_API_KEY, GENIFFY_API_KEY, BREVO_API_KEY, BREVO_SENDER_EMAIL
# Optional for local demo patient CB-001: set DEMO_MODE=true
uvicorn app.main:app --reload --port 8000
```

- FastAPI runs at `http://localhost:8000` (Swagger UI at `http://localhost:8000/docs`).
- On startup, `migrate_database(engine)` creates missing tables/columns and `seed_demo_data(db)` seeds `CB-001` only if `DEMO_MODE=true` and `patients` is empty.

</details>

<details>
<summary>Backend Setup — macOS / Linux</summary>

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env to add PADDLEOCR_ACCESS_TOKEN, GROQ_API_KEY, GENIFFY_API_KEY, BREVO_API_KEY, BREVO_SENDER_EMAIL
# Optional for local demo patient CB-001: set DEMO_MODE=true
uvicorn app.main:app --reload --port 8000
```

- FastAPI runs at `http://localhost:8000` (Swagger UI at `http://localhost:8000/docs`).

</details>

<details>
<summary>Frontend Setup — Windows &amp; macOS / Linux</summary>

```bash
cd frontend
npm install
npm run dev
```

- Web app runs at `http://localhost:3000`.
- If the backend runs on a non-default URL, create `frontend/.env.local` with `NEXT_PUBLIC_API_URL=http://localhost:8000`.
- Typecheck and production build:

```bash
cd frontend
npx tsc --noEmit
npm run build
```

</details>

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="env"></a>

## Environment Variables

All backend variables are read by [backend/app/config.py](backend/app/config.py) from `backend/.env` (never commit `.env`). Use placeholder values only.

| Variable | Scope | Purpose | Required / Optional |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Backend | SQLAlchemy DB URL. Defaults to `sqlite:///.../backend/carebridge.db`. Accepts `postgres://` or `postgresql://` (normalized to `postgresql+psycopg://` for Neon/PostgreSQL). | Optional (defaults to SQLite) |
| `GENIFFY_API_KEY` | Backend | API key for Geniffy SDK (`Geniffy(api_key=...)`). Placeholder: `your_geniffy_api_key`. | Required for visit save, briefing, memory, and Forget Me routes |
| `GROQ_API_KEY` | Backend | API key for Groq prescription structuring and briefing formatting. Placeholder: `your_groq_api_key`. | Optional (falls back to rule-based extraction &amp; plain DB summary) |
| `GROQ_MODEL` | Backend | Groq text model ID (default: `llama-3.3-70b-versatile`). | Optional |
| `GROQ_VISION_MODEL` | Backend | Multimodal Groq model for prescription photos (default in `config.py` / `.env.example`: `qwen/qwen3.8-27b`). | Optional (falls back to `GROQ_MODEL` on failure) |
| `PADDLEOCR_ACCESS_TOKEN` | Backend | Token for `PaddleOCRClient(token=...)`. Placeholder: `your_paddleocr_token`. | Required for `POST /prescriptions/{id}/process` |
| `BREVO_API_KEY` | Backend | Brevo transactional email API key (`https://api.brevo.com/v3/smtp/email`). Placeholder: `your_brevo_api_key`. | Required for registration, login OTP, and email enrollment |
| `BREVO_SENDER_EMAIL` | Backend | Verified Brevo sender address. Placeholder: `your_verified_sender@example.com`. | Required when sending OTP emails |
| `BREVO_SENDER_NAME` | Backend | Sender display name (default: `CareBridge`). | Optional |
| `OTP_HMAC_SECRET` | Backend | Secret key for HMAC-SHA256 OTP hashes. Placeholder: `change-this-to-a-long-random-secret`. | Optional (uses ephemeral per-process secret if blank) |
| `OTP_EXPIRY_SECONDS` | Backend | OTP lifetime in seconds (default: `300`). | Optional |
| `OTP_MAX_ATTEMPTS` | Backend | Max wrong OTP attempts before lock (default: `5`). | Optional |
| `OTP_RESEND_COOLDOWN_SECONDS` | Backend | Cooldown between OTP resends in seconds (default: `60`). | Optional |
| `RATE_LIMIT_WINDOW_SECONDS` | Backend | Sliding-window rate-limit period in seconds (default: `900`). | Optional |
| `RATE_LIMIT_MAX_REQUESTS` | Backend | Max auth/OTP requests per window (default: `10`). | Optional |
| `DEMO_MODE` | Backend | Enables synthetic `CB-001` seeding, `POST /auth/guest`, and `DEMO_PATIENT_TOKEN` (default: `false`). | Optional |
| `DEMO_PATIENT_TOKEN` | Backend | Static demo Bearer token active only when `DEMO_MODE=true` (default: `carebridge-demo-token-cb001`). | Optional |
| `ALLOWED_ORIGINS` | Backend | Comma-separated CORS origins (default: `http://localhost:3000,http://127.0.0.1:3000`). | Optional |
| `MAX_UPLOAD_SIZE_MB` | Backend | Max prescription upload size in MB (default: `10`). | Optional |
| `UPLOAD_DIR` | Backend | Local directory for stored uploads (default: `backend/uploads`; not in `.env.example`). | Optional |
| `HOSPITAL_PROVIDER` / `OVERPASS_API_URL` / `NOMINATIM_API_URL` | Backend | Legacy Overpass/Nominatim config keys in `.env.example` (unused while `hospital_provider.py` serves the curated demo dataset). | Optional (unused) |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend base URL used by `frontend/services/api.ts` (default: `http://localhost:8000`). | Optional |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="api"></a>

## API Endpoints

Protected endpoints require `Authorization: Bearer <token>` (or `X-Patient-Token`).

<details>
<summary>All 32 Backend Routes (click to expand)</summary>

| Method | Path | Auth | Purpose | Source |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | No | Service status, version, `demo_mode`, and integration flags | [health.py](backend/app/routes/health.py) |
| `POST` | `/auth/register` | No | Register patient (`consent_accepted: true` required) and send 6-digit email OTP | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/auth/login` | No | Verify credentials and issue email OTP challenge or enrollment token | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/auth/enroll-email/start` | No | Enroll email for legacy unverified account and send OTP | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/auth/verify-login-otp` | No | Verify 6-digit OTP atomically and return Bearer `access_token` | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/auth/resend-login-otp` | No | Resend OTP after cooldown (`429` if too soon) | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/auth/logout` | Yes | Revoke current Bearer session token | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/auth/guest` | No | Issue guest session for demo patient `CB-001` (`DEMO_MODE=true` only) | [patients.py](backend/app/routes/patients.py) |
| `GET` | `/patients/me` | Yes | Fetch authenticated patient profile and allergies | [patients.py](backend/app/routes/patients.py) |
| `PUT` | `/patients/me` | Yes | Update profile fields (`name`, `date_of_birth`, `phone`, `blood_group`, `preferred_language`, `next_follow_up_note`) | [patients.py](backend/app/routes/patients.py) |
| `DELETE` | `/patients/me` | Yes | Full **Forget Me**: delete Geniffy space, files, docs, visits, allergies, OTPs, sessions, and patient | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/patients/me/allergies` | Yes | Add or update allergy and sync/correct Geniffy memory | [patients.py](backend/app/routes/patients.py) |
| `DELETE` | `/patients/me/allergies/{allergy_id}` | Yes | Delete allergy and delete/correct Geniffy memory | [patients.py](backend/app/routes/patients.py) |
| `POST` | `/visits` | Yes | Create visit with medicines, tests, allergies, and optional hospital link; syncs Geniffy | [visits.py](backend/app/routes/visits.py) |
| `GET` | `/visits` | Yes | List owned visits newest-first | [visits.py](backend/app/routes/visits.py) |
| `POST` | `/visits/briefing` | Yes | Generate `<100`-word Doctor Briefing using Geniffy `recall()` + Groq (or DB fallback) | [visits.py](backend/app/routes/visits.py) |
| `POST` | `/visits/safety-check` | Yes | Run rule-based allergy clash and 30-day repeat-test checks | [visits.py](backend/app/routes/visits.py) |
| `GET` | `/visits/{visit_id}` | Yes | Fetch a single owned visit | [visits.py](backend/app/routes/visits.py) |
| `PUT` | `/visits/{visit_id}` | Yes | Update an owned visit and update/correct Geniffy memory | [visits.py](backend/app/routes/visits.py) |
| `DELETE` | `/visits/{visit_id}` | Yes | Delete an owned visit and delete/correct Geniffy memory | [visits.py](backend/app/routes/visits.py) |
| `POST` | `/prescriptions/upload` | Yes | Upload JPG, JPEG, PNG, or PDF prescription (`max 10 MB`, auto-resized to `1600px`) | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `POST` | `/prescriptions/{document_id}/process` | Yes | Run `PaddleOCRClient` + Groq Vision/text extraction + uncertainty validation | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `POST` | `/prescriptions/{document_id}/re-extract` | Yes | Re-run Groq extraction on edited draft text without re-running OCR or saving | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `GET` | `/prescriptions/{document_id}` | Yes | Fetch prescription document metadata, OCR text, and extracted JSON | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `GET` | `/prescriptions/{document_id}/file` | Yes | Serve the original uploaded prescription file | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `PUT` | `/prescriptions/{document_id}/verify` | Yes | Confirm (`confirmed: true`) to save visit + sync Geniffy, or reject (`action: "reject"`) | [prescriptions.py](backend/app/routes/prescriptions.py) |
| `GET` | `/memory` | Yes | List or search (`?query=`) stored Geniffy memories | [memory.py](backend/app/routes/memory.py) |
| `DELETE` | `/memory` | Yes | Forget Geniffy space (`?wipe_records=true` also runs full **Forget Me**) | [memory.py](backend/app/routes/memory.py) |
| `GET` | `/api/hospitals/cities` | Yes | List curated states and cities | [hospitals.py](backend/app/routes/hospitals.py) |
| `GET` | `/api/hospitals` | Yes | List demo hospitals for a given `state` and `city` (optional `query`) | [hospitals.py](backend/app/routes/hospitals.py) |
| `GET` | `/api/hospitals/search` | Yes | Search demo hospitals by name/locality within `state` and `city` | [hospitals.py](backend/app/routes/hospitals.py) |
| `POST` | `/api/hospitals/select` | Yes | Save/upsert a selected hospital catalog entry without creating a visit | [hospitals.py](backend/app/routes/hospitals.py) |

</details>

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="safety"></a>

## 🛡️ Safety and Privacy

- **Consent:** `POST /auth/register` requires `consent_accepted=true` and records `consented_at`. *(Current limitation: `memory.py` does not re-check `consent_accepted` on every memory call, and the Settings memory toggle in `ProfileSettingsView.tsx` sends `consent_given` which is not yet wired to `PatientUpdateRequest` on the backend—marked planned.)*
- **OTP Email Verification:** Sign-in and registration use 6-digit OTP codes hashed with HMAC-SHA256 (`otp_service.py`), single-use atomic consumption, attempt lockouts (`OTP_MAX_ATTEMPTS`), resend cooldowns, and sliding-window rate limits (`rate_limit.py`).
- **Patient Confirms Extracted Text:** Unverified OCR drafts are never added to `Visit` history or Geniffy until the patient checks the confirmation box (`confirmed: true` on `PUT /prescriptions/{document_id}/verify`). Missing hospital names, doctor names, dates, diagnoses, dosages, or `"as written"` lines are flagged in `uncertain_fields`.
- **Allergy & Repeat-Test Alerts:** `safety.py` flags drug-class clashes (`penicillin`, `sulfa`, `nsaid`, `cephalosporin`, including `amoxyclav`, `co-amoxiclav`, `sulpha`) and tests recorded within `30` days.
- **Test Data Only:** This buildathon prototype is intended strictly for synthetic test data (such as `CB-001`). Do not upload real patient PHI.
- **Prototype Limitations:** `OTP_HMAC_SECRET` falls back to an in-memory secret if omitted; `rate_limit.py` uses in-process memory; there is no separate pre-upload consent modal before sending images/text to PaddleOCR or Groq when live keys are configured; changing only a medicine's dose on `PUT /visits/{id}` does not currently trigger `memories.correct()`.
- **Not Medical Advice:** CareBridge organizes patient-verified records and flags potential conflicts for clinician review. It does not diagnose conditions, recommend or alter medicines, or replace medical professionals.

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="demo-mode"></a>

## Demo Mode and Fallbacks

| Key / Flag | When Missing or Disabled | Actual Behavior in Code |
| :--- | :--- | :--- |
| `GENIFFY_API_KEY` | Missing or placeholder | **No fallback:** `_get_client()` raises `MemoryServiceError`, causing `/visits`, `/visits/briefing`, `/memory`, `/patients/me` (`DELETE`), `/patients/me/allergies`, and `/prescriptions/{id}/verify` to return HTTP `502`. |
| `PADDLEOCR_ACCESS_TOKEN` | Missing or placeholder | **No fallback:** `extract_text_with_paddleocr()` raises `OCRServiceError`, causing `POST /prescriptions/{id}/process` to return HTTP `502`. |
| `BREVO_API_KEY` / `BREVO_SENDER_EMAIL` | Missing or placeholder | **No fallback:** `send_otp_email()` raises `EmailDeliveryError`, causing `/auth/register`, `/auth/login`, `/auth/enroll-email/start`, and `/auth/resend-login-otp` to return HTTP `502`. |
| `GROQ_VISION_MODEL` | Vision API call fails or unset | **Fallback active:** `groq_extractor.py` logs a warning and falls back to text-only `GROQ_MODEL` (`llama-3.3-70b-versatile`). |
| `GROQ_API_KEY` | Missing or placeholder | **Fallback active:** `groq_extractor.py` uses deterministic `_rule_based_extract()`, and `summary.py` uses `plain_summary` from DB records. |
| `DEMO_MODE` | `false` (default) | Disables `CB-001` startup seeding, returns `403` on `POST /auth/guest`, and disables `DEMO_PATIENT_TOKEN`. Set `DEMO_MODE=true` for local demo mode. |
| Frontend offline mode | Backend unreachable | **No offline fallback:** `frontend/services/api.ts` surfaces a clear connection/timeout error banner rather than faking local data. |

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="troubleshooting"></a>

## Troubleshooting

- **Wrong Python version (`paddleocr` install fails):** `paddleocr>=3.8.0,<3.9.0` and `numpy>=1.24,<2.4` require **Python 3.12**. Verify with `python --version` inside your activated `.venv`; recreate with `py -3.12 -m venv .venv` (Windows) or `python3.12 -m venv .venv` (macOS/Linux) if needed.
- **Old SQLite database (`no such column` errors):** `migrate_database` automatically adds `patients.email`, `patients.email_verified`, and `visits.hospital_id`, but if you have an older `backend/carebridge.db` created before `consent_accepted` / `consented_at` were added to `Patient`, delete or back up `backend/carebridge.db` and restart `uvicorn` so SQLAlchemy recreates the schema cleanly.
- **Duplicate `.env` lines:** In `pydantic-settings`, if the same key (such as `GROQ_MODEL` or `DATABASE_URL`) appears twice in `backend/.env`, the last line silently overrides earlier ones. Keep one entry per variable.
- **Outdated or failing Groq model:** Verify `GROQ_MODEL=llama-3.3-70b-versatile` in `backend/.env` (older decommissioned models will fail extraction with `502`). If `GROQ_VISION_MODEL` (`qwen/qwen3.8-27b`) fails on a photo, extraction automatically falls back to `GROQ_MODEL`.
- **Neon / PostgreSQL `DATABASE_URL` scheme:** Standard `postgres://...` or `postgresql://...` connection strings from Neon are automatically normalized by `normalize_database_url()` in `backend/app/database.py` to `postgresql+psycopg://...` for `psycopg` v3, with `pool_pre_ping=True`. Ensure `?sslmode=require` is preserved for Neon.
- **`pytest` not found on a clean clone:** `pytest` is not listed in `backend/requirements.txt`. Install it into `.venv` via `pip install pytest` before running tests.

<p align="right"><a href="#top">Back to top</a></p>

---

<a id="team"></a>

## Tests, Future Work, and Team

### Tests
Backend tests are in [backend/tests/test_carebridge.py](backend/tests/test_carebridge.py) and [backend/tests/test_database.py](backend/tests/test_database.py) (13 total test cases mocking Brevo, `PaddleOCRClient`, Groq, and `Geniffy`, plus SQLite/PostgreSQL URL normalization checks):

```bash
cd backend
pip install pytest
pytest -v
```

Frontend typecheck and build:

```bash
cd frontend
npx tsc --noEmit
npm run build
```

<!-- TODO: Add automated frontend unit/E2E tests -->

### Future Work (Planned)
- Align backend `consent_accepted`/`consented_at` with frontend Settings consent toggle (`consent_given`), enforce `consent_accepted` inside `memory.py`, and migrate legacy DBs for consent columns.
- Fix `backend/check_geniffy.py` (`_client` -&gt; `_get_client` and `messages=[...]` signature).
- Call `correct_matching_memories` when a medicine's dosage/frequency/duration changes (not only when its name is removed), and add an inline edit-visit modal in `VisitHistoryView.tsx`.
- Bengali translation for backend-generated `DoctorBriefingOut` summaries.
- Live hospital directory integration (Overpass/Nominatim) or removal of unused provider settings in `.env.example` and unused `leaflet` dependency in `frontend/package.json`.
- Persistent `OTP_HMAC_SECRET` validation and shared rate-limiter storage for multi-worker deployments.

### Team & Submission Links
<!-- TODO: Add Studio1 Buildathon 2026 team member names, roles, screenshots, demo video URL, and submission links -->
- **Team:** TODO — add team member names and roles.
- **Demo Video:** TODO — add walkthrough video link.
- **Live / Pitch Links:** TODO — add deployment and submission links.

<p align="right"><a href="#top">Back to top</a></p>
