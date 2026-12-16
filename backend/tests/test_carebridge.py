from io import BytesIO
from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient
from PIL import Image

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.main import create_app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_carebridge.db"
    upload_dir = tmp_path / "uploads"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))

    # Clear cached settings & rebind database engine to isolated test DB
    from app.config import get_settings
    get_settings.cache_clear()

    import app.database as database_mod
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    database_mod.engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    database_mod.SessionLocal = sessionmaker(
        autocommit=False, autoflush=False, bind=database_mod.engine, future=True
    )

    import app.main as main_mod
    main_mod.engine = database_mod.engine
    main_mod.SessionLocal = database_mod.SessionLocal

    app = create_app()
    with TestClient(app) as c:
        yield c


def _make_sample_png() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (120, 80), color=(255, 255, 255)).save(buf, format="PNG")
    return buf.getvalue()


def test_health_and_auth_isolation(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    # Unauthenticated access must fail
    unauth = client.get("/patients/me")
    assert unauth.status_code == 401

    # Guest login returns demo patient Mr. Rahman (CB-001)
    guest = client.post("/auth/guest")
    assert guest.status_code == 200
    data = guest.json()
    assert data["patient"]["patient_code"] == "CB-001"
    token = data["access_token"]

    me = client.get("/patients/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["name"] == "Mr. Rahman"


def test_prescription_upload_ocr_extract_and_verify_flow(client: TestClient):
    token = client.post("/auth/guest").json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Reject unsupported file type
    bad = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("script.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad.status_code == 400

    # Upload valid PNG
    png_bytes = _make_sample_png()
    up = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("sskm_rx.png", png_bytes, "image/png")},
    )
    assert up.status_code == 201
    doc_id = up.json()["document_id"]
    assert up.json()["verification_status"] == "pending"

    # Process OCR + Groq extraction
    proc = client.post(f"/prescriptions/{doc_id}/process", headers=headers)
    assert proc.status_code == 200
    body = proc.json()
    assert "Viral fever" in (body["extracted_text"] or "")
    assert body["extracted_data"]["diagnosis"] == "Viral fever"
    assert len(body["extracted_data"]["medicines"]) >= 1
    assert any(m["verification_required"] for m in body["extracted_data"]["medicines"])

    # Cannot verify without confirmed=True
    unconfirmed = client.put(
        f"/prescriptions/{doc_id}/verify",
        headers=headers,
        json={
            "hospital_name": "SSKM Hospital",
            "visit_date": "2025-05-01",
            "diagnosis": "Viral fever",
            "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg"}],
            "tests": [],
            "confirmed": False,
            "action": "verify",
        },
    )
    assert unconfirmed.status_code == 400

    # Confirm and save verified visit
    verified = client.put(
        f"/prescriptions/{doc_id}/verify",
        headers=headers,
        json={
            "hospital_name": "SSKM Hospital",
            "visit_date": "2025-05-01",
            "diagnosis": "Viral fever",
            "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg", "duration": "5 days"}],
            "tests": [{"test_name": "Blood test", "status": "ordered"}],
            "confirmed": True,
            "action": "verify",
        },
    )
    assert verified.status_code == 200
    assert verified.json()["verification_status"] == "verified"
    assert verified.json()["visit_id"] is not None


def test_safety_checks_briefing_and_memory_delete(client: TestClient):
    token = client.post("/auth/guest").json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Safety check: Amoxicillin (Penicillin class) + HbA1c repeat test
    safety = client.post(
        "/visits/safety-check",
        headers=headers,
        json={"medicines": ["Amoxicillin 500mg"], "tests": ["HbA1c"]},
    )
    assert safety.status_code == 200
    s_data = safety.json()
    assert s_data["has_allergy_clash"] is True
    assert s_data["has_repeat_test"] is True

    # Doctor briefing
    brief = client.post(
        "/visits/briefing",
        headers=headers,
        json={"reason_for_visit": "Fever again"},
    )
    assert brief.status_code == 200
    b_data = brief.json()
    assert b_data["patient_code"] == "CB-001"
    assert "Penicillin" in b_data["active_allergies"]

    # Memory retrieve & delete
    mem_before = client.get("/memory?query=Fever", headers=headers)
    assert mem_before.status_code == 200
    assert mem_before.json()["total"] > 0

    deleted = client.delete("/memory", headers=headers)
    assert deleted.status_code == 200

    mem_after = client.get("/memory", headers=headers)
    assert mem_after.status_code == 200
    assert mem_after.json()["total"] == 0
