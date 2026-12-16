# CareBridge – Continuity of Care Across Hospitals

**Version:** 2.0  
Patient-controlled healthcare history platform with AI-assisted prescription reading (PaddleOCR + Groq), patient verification, SQLite persistence, contextual memory (Geniffy), safety alerts, and 30-second doctor briefings in **English & Bengali (`বাংলা | EN`)**.

## Project Structure

- `backend/` — FastAPI + SQLAlchemy + SQLite + PaddleOCR + Groq + Geniffy services
- `frontend/` — Next.js + TypeScript + Tailwind CSS responsive web application

## Quick Start

### 1. Start the Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

API docs available at `http://localhost:8000/docs`.

### 2. Start the Frontend (Next.js)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

> **Demo Mode:** Out of the box, CareBridge runs with synthetic demo patient **Mr. Rahman (`CB-001`)**. You can sign in with phone `01711000001` / password `carebridge` or click **Continue as Guest**. If `PADDLEOCR_ACCESS_TOKEN`, `GROQ_API_KEY`, or `GENIFFY_API_KEY` are not set in `backend/.env`, the backend cleanly falls back to deterministic demo extraction and local contextual memory so the end-to-end flow works offline too.
