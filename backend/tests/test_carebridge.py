from io import BytesIO
import json
from pathlib import Path
import sys
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import get_settings
from app.main import create_app
import app.services.groq_extractor as groq_mod
import app.services.memory as memory_mod
import app.services.paddle_ocr as paddle_ocr_mod
import app.services.summary as summary_mod


def _make_sample_png() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (120, 80), color=(255, 255, 255)).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_carebridge.db"
    upload_dir = tmp_path / "uploads"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    monkeypatch.setenv("GENIFFY_API_KEY", "test-geniffy-key")
    monkeypatch.setenv("PADDLEOCR_ACCESS_TOKEN", "test-paddle-token")
    monkeypatch.setenv("GROQ_API_KEY", "test-groq-key")
    monkeypatch.setenv("DEMO_MODE", "true")
    get_settings.cache_clear()

    spaces_store = {}
    geniffy_calls = {"add": [], "briefing": [], "correct": [], "forget_space": []}

    class FakeGeniffy:
        def __init__(self, api_key=None):
            self.api_key = api_key
            self._space_name = None
            self.memories = self
            self.sources = self

        def space(self, name):
            clone = FakeGeniffy(api_key=self.api_key)
            clone._space_name = name
            return clone

        def add(self, text=None, *, messages=None, external_id=None, said_at=None, **_kwargs):
            bucket = spaces_store.setdefault(self._space_name, {})
            content = text or (messages[0]["content"] if messages else "")
            geniffy_calls["add"].append((self._space_name, content, external_id))
            key = external_id or f"mem-{len(bucket) + 1}"
            bucket[key] = SimpleNamespace(
                id=len(bucket) + 1,
                text=content,
                kind="detail",
                about=None,
                date=said_at,
                said_at=said_at,
                learned_at=None,
                source=SimpleNamespace(title="CareBridge"),
            )
            return SimpleNamespace(id=key)

        def list(self, **_kwargs):
            bucket = spaces_store.get(self._space_name, {})
            return SimpleNamespace(memories=list(bucket.values()), counts={}, total=len(bucket))

        def search(self, q="", **_kwargs):
            bucket = spaces_store.get(self._space_name, {})
            return [
                m
                for m in bucket.values()
                if q.lower() in m.text.lower() or "allergy" in m.text.lower()
            ]

        def briefing(self, *, cue="", **_kwargs):
            geniffy_calls["briefing"].append((self._space_name, cue))
            bucket = spaces_store.get(self._space_name, {})
            return "\n".join(m.text for m in bucket.values())

        def delete(self, source_id=None, *, external_id=None):
            bucket = spaces_store.get(self._space_name, {})
            if external_id:
                bucket.pop(external_id, None)

        def correct(self, memory_id, text):
            geniffy_calls["correct"].append((self._space_name, memory_id, text))
            bucket = spaces_store.get(self._space_name, {})
            for mem in bucket.values():
                if mem.id == int(memory_id):
                    mem.text = text
                    return {"corrected": True, "id": memory_id}
            return {"corrected": False}

        def forget_space(self, name):
            geniffy_calls["forget_space"].append(name)
            spaces_store.pop(name, None)
            return {"deleted": True}

        def close(self):
            pass

    monkeypatch.setattr(memory_mod, "Geniffy", FakeGeniffy)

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
        c.fake_geniffy_store = spaces_store
        c.geniffy_calls = geniffy_calls
        c.db_session_factory = database_mod.SessionLocal
        c.upload_dir = upload_dir
        yield c


def _install_fake_ocr_and_groq(monkeypatch, ocr_lines, groq_payload, summary_text=None, fail_summary_groq=False):
    class FakePaddleOCRClient:
        def __init__(self, token=None):
            self.token = token

        def ocr(self, file_path=None):
            del file_path
            return SimpleNamespace(pages=[SimpleNamespace(pruned_result={"rec_texts": ocr_lines})])

        def close(self):
            pass

    class FakeHttpResponse:
        def __init__(self, content: str):
            self._content = content

        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": self._content}}]}

    class FakeGroqHttpxClient:
        def __init__(self, *args, **kwargs):
            del args, kwargs

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            del url, headers
            system_msg = (json or {}).get("messages", [{}])[0].get("content", "")
            if "clinical summary formatter" in system_msg:
                if fail_summary_groq:
                    raise httpx.HTTPError("Simulated Groq timeout")
                return FakeHttpResponse(
                    summary_text
                    or "Allergies: penicillin drugs. Patient visited SSKM Hospital for Viral fever; prescribed Paracetamol 500 mg; ordered Blood test."
                )
            return FakeHttpResponse(json_lib_dumps(groq_payload))

    import json as _json
    json_lib_dumps = _json.dumps

    monkeypatch.setattr(paddle_ocr_mod, "PaddleOCRClient", FakePaddleOCRClient)
    monkeypatch.setattr(groq_mod.httpx, "Client", FakeGroqHttpxClient)
    monkeypatch.setattr(summary_mod.httpx, "Client", FakeGroqHttpxClient)


def test_health_auth_consent_bcrypt_and_demo_mode_gate(client: TestClient, monkeypatch):
    from app.models import Patient

    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert res.json()["demo_mode"] is True

    # Unauthenticated access rejected
    assert client.get("/patients/me").status_code == 401

    # Registration requires consent_accepted=True
    no_consent = client.post(
        "/auth/register",
        json={
            "name": "Test Patient",
            "phone": "01800000001",
            "password": "mysecretpassword",
            "consent_accepted": False,
        },
    )
    assert no_consent.status_code == 400

    reg = client.post(
        "/auth/register",
        json={
            "name": "Test Patient",
            "phone": "01800000001",
            "password": "mysecretpassword",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201
    assert reg.json()["patient"]["consent_accepted"] is True

    # Password is stored hashed with bcrypt, not plaintext or SHA-256
    with client.db_session_factory() as db:
        stored = db.query(Patient).filter(Patient.phone == "01800000001").first()
        assert stored is not None
        assert stored.password_hash.startswith("$2")

    assert (
        client.post(
            "/auth/login",
            json={"phone": "01800000001", "password": "mysecretpassword"},
        ).status_code
        == 200
    )

    # DEMO_MODE=false disables guest login & DEMO_PATIENT_TOKEN
    monkeypatch.setenv("DEMO_MODE", "false")
    get_settings.cache_clear()
    assert client.post("/auth/guest").status_code == 403
    assert (
        client.get(
            "/patients/me",
            headers={"Authorization": f"Bearer {get_settings().demo_patient_token}"},
        ).status_code
        == 401
    )


def test_hospital_a_to_hospital_b_continuity_and_clash_flag(client: TestClient, monkeypatch):
    from app.seed import seed_demo_data

    # Register synthetic test patient with consent
    reg = client.post(
        "/auth/register",
        json={
            "name": "Synthetic Patient",
            "phone": "01811223344",
            "password": "testpassword123",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201
    patient_id = reg.json()["patient"]["patient_id"]
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    space_key = f"user_patient-{patient_id}"

    # 1) Hospital A: Upload prescription, OCR + Groq extract, verify & save once
    hosp_a_groq = {
        "patient_name": "Synthetic Patient",
        "hospital_name": "Hospital A (SSKM)",
        "doctor_name": "Dr. R. Mukherjee",
        "prescription_date": "2025-04-25",
        "diagnosis": "Viral fever",
        "medicines": [
            {
                "name": "Paracetamol",
                "dosage": "500 mg",
                "frequency": "As written",
                "duration": "5 days",
                "verification_required": True,
            }
        ],
        "tests": [{"name": "Blood test", "status": "ordered"}],
        "follow_up": "2 weeks",
        "allergies_mentioned": ["penicillin drugs"],
        "uncertain_fields": ["medicine:Paracetamol"],
    }
    _install_fake_ocr_and_groq(
        monkeypatch,
        ocr_lines=[
            "Hospital A (SSKM)",
            "Diagnosis: Viral fever",
            "1. Paracetamol 500 mg - As written - 5 days",
            "Tests Ordered: Blood test",
            "Allergy: penicillin drugs",
        ],
        groq_payload=hosp_a_groq,
    )

    up_a = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("hosp_a_rx.png", _make_sample_png(), "image/png")},
    )
    assert up_a.status_code == 201
    doc_a_id = up_a.json()["document_id"]

    # Before confirmation, nothing is saved to Geniffy
    assert space_key not in client.fake_geniffy_store

    proc_a = client.post(f"/prescriptions/{doc_a_id}/process", headers=headers)
    assert proc_a.status_code == 200
    assert proc_a.json()["ocr_provider"] == "paddleocr-sdk"
    assert proc_a.json()["extracted_data"]["diagnosis"] == "Viral fever"

    # Unconfirmed save rejected
    assert (
        client.put(
            f"/prescriptions/{doc_a_id}/verify",
            headers=headers,
            json={
                "hospital_name": "Hospital A (SSKM)",
                "visit_date": "2025-04-25",
                "diagnosis": "Viral fever",
                "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg"}],
                "tests": [{"test_name": "Blood test", "status": "ordered"}],
                "allergies": ["penicillin drugs"],
                "confirmed": False,
                "action": "verify",
            },
        ).status_code
        == 400
    )

    # Confirm Hospital A prescription
    ver_a = client.put(
        f"/prescriptions/{doc_a_id}/verify",
        headers=headers,
        json={
            "hospital_name": "Hospital A (SSKM)",
            "visit_date": "2025-04-25",
            "diagnosis": "Viral fever",
            "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg", "duration": "5 days"}],
            "tests": [{"test_name": "Blood test", "status": "ordered"}],
            "allergies": ["penicillin drugs"],
            "confirmed": True,
            "action": "verify",
        },
    )
    assert ver_a.status_code == 200
    visit_a_id = ver_a.json()["visit_id"]
    assert space_key in client.fake_geniffy_store

    # Restart seeding must not re-add data
    add_count_before = len(client.geniffy_calls["add"])
    with client.db_session_factory() as db:
        seed_demo_data(db)
    assert len(client.geniffy_calls["add"]) == add_count_before

    # 2) Hospital B: Generate briefing -> calls recall(), shows allergy & blood test, <100 words, no false clash
    brief_b = client.post(
        "/visits/briefing",
        headers=headers,
        json={"reason_for_visit": "Fever again"},
    )
    assert brief_b.status_code == 200
    b_data = brief_b.json()
    assert (space_key, "Fever again") in client.geniffy_calls["briefing"]
    assert "penicillin drugs" in b_data["active_allergies"]
    assert any("Blood test" in t for t in b_data["recent_tests"])
    assert len(b_data["summary_text"].split()) < 100
    assert b_data["safety_alerts"] == []
    assert b_data["allergy_alert_banner"] is None

    # If Groq fails during briefing, fall back cleanly to plain record summary
    _install_fake_ocr_and_groq(
        monkeypatch,
        ocr_lines=["Hospital B", "1. Amoxyclav 625 mg", "Tests Ordered: Blood test"],
        groq_payload={
            "hospital_name": "Hospital B",
            "diagnosis": "Tonsillitis",
            "medicines": [{"name": "Amoxyclav", "dosage": "625 mg", "verification_required": True}],
            "tests": [{"name": "Blood test", "status": "ordered"}],
        },
        fail_summary_groq=True,
    )
    brief_fallback = client.post(
        "/visits/briefing",
        headers=headers,
        json={"reason_for_visit": "Fever again"},
    )
    assert brief_fallback.status_code == 200
    assert "penicillin drugs" in brief_fallback.json()["summary_text"]

    # Hospital B clashing prescription check (Amoxyclav vs "penicillin drugs" + repeat Blood test)
    # Record Hospital A blood test as today's/recent visit so lookback window triggers repeat-test check
    recent_visit = client.post(
        "/visits",
        headers=headers,
        json={
            "hospital_name": "Hospital A (SSKM)",
            "visit_date": "2026-12-10",
            "diagnosis": "Viral fever",
            "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg"}],
            "tests": [{"test_name": "Blood test", "status": "ordered"}],
        },
    )
    assert recent_visit.status_code == 201

    safety_b = client.post(
        "/visits/safety-check",
        headers=headers,
        json={"medicines": ["Amoxyclav 625 mg"], "tests": ["Blood test"]},
    )
    assert safety_b.status_code == 200
    s_data = safety_b.json()
    assert s_data["has_allergy_clash"] is True
    assert s_data["has_repeat_test"] is True

    # Updating a medicine corrects old Geniffy memory
    upd = client.put(
        f"/visits/{visit_a_id}",
        headers=headers,
        json={"medicines": [{"medicine_name": "Cetirizine", "dosage": "10 mg"}]},
    )
    assert upd.status_code == 200
    assert any("Paracetamol" in call[2] for call in client.geniffy_calls["correct"])


def test_forget_me_deletes_geniffy_files_records_sessions_and_patient(client: TestClient, monkeypatch):
    from app.models import (
        Allergy,
        AuthSession,
        MedicalTest,
        Medicine,
        Patient,
        PrescriptionDocument,
        Visit,
    )

    reg = client.post(
        "/auth/register",
        json={
            "name": "Forget Me Patient",
            "phone": "01955667788",
            "password": "forgetmepass1",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201
    patient_id = reg.json()["patient"]["patient_id"]
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    _install_fake_ocr_and_groq(
        monkeypatch,
        ocr_lines=["Clinic X", "Diagnosis: Cold", "1. Cetirizine 10 mg"],
        groq_payload={
            "hospital_name": "Clinic X",
            "diagnosis": "Cold",
            "medicines": [{"name": "Cetirizine", "dosage": "10 mg", "verification_required": True}],
            "tests": [{"name": "CBC", "status": "ordered"}],
            "allergies_mentioned": ["Sulfa"],
        },
    )

    up = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("forget_rx.png", _make_sample_png(), "image/png")},
    )
    assert up.status_code == 201
    doc_id = up.json()["document_id"]
    assert client.post(f"/prescriptions/{doc_id}/process", headers=headers).status_code == 200
    assert (
        client.put(
            f"/prescriptions/{doc_id}/verify",
            headers=headers,
            json={
                "hospital_name": "Clinic X",
                "visit_date": "2026-12-01",
                "diagnosis": "Cold",
                "medicines": [{"medicine_name": "Cetirizine", "dosage": "10 mg"}],
                "tests": [{"test_name": "CBC", "status": "ordered"}],
                "allergies": ["Sulfa"],
                "confirmed": True,
                "action": "verify",
            },
        ).status_code
        == 200
    )

    patient_upload_dir = client.upload_dir / f"patient_{patient_id}"
    assert patient_upload_dir.exists()
    assert any(patient_upload_dir.iterdir())
    assert f"user_patient-{patient_id}" in client.fake_geniffy_store

    # Trigger "Forget me"
    res = client.delete("/patients/me", headers=headers)
    assert res.status_code == 200
    assert f"user_patient-{patient_id}" in client.geniffy_calls["forget_space"]
    assert f"user_patient-{patient_id}" not in client.fake_geniffy_store
    assert not patient_upload_dir.exists()

    # Verify DB records, sessions, and patient are completely removed
    with client.db_session_factory() as db:
        assert db.query(Patient).filter(Patient.patient_id == patient_id).first() is None
        assert db.query(AuthSession).filter(AuthSession.patient_id == patient_id).count() == 0
        assert db.query(Visit).filter(Visit.patient_id == patient_id).count() == 0
        assert db.query(Allergy).filter(Allergy.patient_id == patient_id).count() == 0
        assert (
            db.query(PrescriptionDocument)
            .filter(PrescriptionDocument.patient_id == patient_id)
            .count()
            == 0
        )

    assert client.get("/patients/me", headers=headers).status_code == 401
    assert (
        client.post(
            "/auth/login",
            json={"phone": "01955667788", "password": "forgetmepass1"},
        ).status_code
        == 401
    )
