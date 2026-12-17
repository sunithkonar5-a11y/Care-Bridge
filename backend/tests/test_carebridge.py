from io import BytesIO
from pathlib import Path
import sys

from fastapi.testclient import TestClient
from geniffy import GeniffyError
from PIL import Image
import pytest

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
    monkeypatch.setenv("GENIFFY_API_KEY", "")
    monkeypatch.setenv("PADDLEOCR_ACCESS_TOKEN", "")
    monkeypatch.setenv("GROQ_API_KEY", "")

    # Clear cached settings & rebind database engine to isolated test DB
    from app.config import get_settings
    get_settings.cache_clear()

    import app.services.memory as memory_mod
    memory_mod._LOCAL_MEMORY_STORE.clear()
    memory_mod._DELETED_MEMORY_PATIENTS.clear()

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


class _FakeSources:
    def __init__(self, calls: list):
        self._calls = calls

    def delete(self, external_id: str):
        self._calls.append(("sources.delete", external_id))


class _FakeMemories:
    def __init__(self, calls: list):
        self._calls = calls

    def add(self, text: str, external_id: str, title: str):
        self._calls.append(("memories.add", external_id, title, text))


class _FakeSpace:
    def __init__(self, name: str, calls: list, briefing_text: str):
        self.name = name
        self._calls = calls
        self._briefing_text = briefing_text
        self.memories = _FakeMemories(calls)
        self.sources = _FakeSources(calls)

    def briefing(self, cue: str, budget_chars: int = 2000) -> str:
        self._calls.append(("space.briefing", self.name, cue, budget_chars))
        return self._briefing_text


class _FakeGeniffyClient:
    def __init__(self, briefing_text: str = "- Penicillin allergy", fail_delete: bool = False):
        self.calls: list = []
        self.briefing_text = briefing_text
        self.fail_delete = fail_delete

    def space(self, name: str) -> _FakeSpace:
        self.calls.append(("space", name))
        return _FakeSpace(name, self.calls, self.briefing_text)

    def forget_space(self, name: str) -> None:
        self.calls.append(("forget_space", name))
        if self.fail_delete:
            raise GeniffyError("Simulated Geniffy delete failure")


def test_consent_defaults_login_never_grants_and_geniffy_guard(client: TestClient, monkeypatch):
    import app.database as database_mod
    import app.services.memory as memory_mod
    from app.auth import hash_password
    from app.config import get_settings
    from app.models import Patient

    # Seeded demo patient CB-001 has consent_given=True and consent_at set
    guest = client.post("/auth/guest")
    assert guest.status_code == 200
    demo_patient = guest.json()["patient"]
    assert demo_patient["consent_given"] is True
    assert demo_patient["consent_at"] is not None

    # New patient defaults to consent_given=False and consent_at=None
    db = database_mod.SessionLocal()
    try:
        new_patient = Patient(
            patient_code="CB-002",
            name="Ms. Sen",
            phone="01811000002",
            password_hash=hash_password("secret123"),
        )
        db.add(new_patient)
        db.commit()
        db.refresh(new_patient)
        assert new_patient.consent_given is False
        assert new_patient.consent_at is None
        new_patient_id = new_patient.patient_id
    finally:
        db.close()

    # Enable Geniffy key in settings and mock _client (no live API calls)
    fake_geniffy = _FakeGeniffyClient()
    monkeypatch.setenv("GENIFFY_API_KEY", "test-geniffy-key")
    get_settings.cache_clear()
    monkeypatch.setattr(memory_mod, "_client", lambda: fake_geniffy)

    # Login must never grant consent
    login = client.post(
        "/auth/login", json={"phone": "01811000002", "password": "secret123"}
    )
    assert login.status_code == 200
    assert login.json()["patient"]["consent_given"] is False
    assert login.json()["patient"]["consent_at"] is None
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # Without consent, creating a visit, reading memory, or generating a briefing never touches Geniffy
    created = client.post(
        "/visits",
        headers=headers,
        json={
            "hospital_name": "SSKM Hospital",
            "visit_date": "2025-05-01",
            "diagnosis": "Seasonal Flu",
            "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg"}],
            "tests": [],
            "allergies": ["Sulfa"],
        },
    )
    assert created.status_code == 201
    mem_no_consent = client.get("/memory", headers=headers)
    assert mem_no_consent.status_code == 200
    assert mem_no_consent.json()["total"] == 0
    brief_no_consent = client.post("/visits/briefing", headers=headers, json={"reason_for_visit": "Flu"})
    assert brief_no_consent.status_code == 200
    assert brief_no_consent.json()["memory_highlights"] == []
    assert fake_geniffy.calls == []

    # Explicit PUT /patients/me with consent_given=True grants consent and syncs to Geniffy
    granted = client.put("/patients/me", headers=headers, json={"consent_given": True})
    assert granted.status_code == 200
    assert granted.json()["consent_given"] is True
    assert granted.json()["consent_at"] is not None
    assert any(c[0] == "memories.add" for c in fake_geniffy.calls)

    fake_geniffy.calls.clear()
    mem_with_consent = client.get("/memory?query=Flu", headers=headers)
    assert mem_with_consent.status_code == 200
    assert mem_with_consent.json()["provider"] == "geniffy"
    assert any(c[0] == "space.briefing" and c[1] == f"patient_{new_patient_id}" for c in fake_geniffy.calls)

    # Revoking CB-001 consent stays revoked across guest login
    cb001_headers = {"Authorization": f"Bearer {guest.json()['access_token']}"}
    revoked = client.put("/patients/me", headers=cb001_headers, json={"consent_given": False})
    assert revoked.status_code == 200
    assert revoked.json()["consent_given"] is False
    assert revoked.json()["consent_at"] is None
    guest_again = client.post("/auth/guest")
    assert guest_again.status_code == 200
    assert guest_again.json()["patient"]["consent_given"] is False
    assert guest_again.json()["patient"]["consent_at"] is None


def test_consent_revoke_clears_cache_deletes_geniffy_and_reports_error(
    client: TestClient, monkeypatch
):
    import app.services.memory as memory_mod
    from app.config import get_settings

    fake_geniffy = _FakeGeniffyClient()
    monkeypatch.setenv("GENIFFY_API_KEY", "test-geniffy-key")
    get_settings.cache_clear()
    monkeypatch.setattr(memory_mod, "_client", lambda: fake_geniffy)

    guest = client.post("/auth/guest").json()
    patient_id = guest["patient"]["patient_id"]
    headers = {"Authorization": f"Bearer {guest['access_token']}"}

    # Populate local cache
    mem_before = client.get("/memory", headers=headers)
    assert mem_before.status_code == 200
    assert patient_id in memory_mod._LOCAL_MEMORY_STORE

    # Revoke succeeds: clears local cache and calls forget_space
    fake_geniffy.calls.clear()
    revoke_ok = client.put("/patients/me", headers=headers, json={"consent_given": False})
    assert revoke_ok.status_code == 200
    assert revoke_ok.json()["consent_given"] is False
    assert revoke_ok.json()["consent_at"] is None
    assert patient_id not in memory_mod._LOCAL_MEMORY_STORE
    assert ("forget_space", f"patient_{patient_id}") in fake_geniffy.calls

    # Re-grant, then simulate Geniffy failure on revoke
    regrant = client.put("/patients/me", headers=headers, json={"consent_given": True})
    assert regrant.status_code == 200
    assert patient_id in memory_mod._LOCAL_MEMORY_STORE

    fake_geniffy.fail_delete = True
    revoke_fail = client.put("/patients/me", headers=headers, json={"consent_given": False})
    assert revoke_fail.status_code == 502
    assert "geniffy" in revoke_fail.json()["detail"].lower()
    assert patient_id not in memory_mod._LOCAL_MEMORY_STORE
    assert client.get("/patients/me", headers=headers).json()["consent_given"] is False


def test_wipe_records_deletes_prescription_documents_and_uploaded_files(
    client: TestClient, tmp_path
):
    import app.database as database_mod
    from app.models import PrescriptionDocument

    guest = client.post("/auth/guest").json()
    patient_id = guest["patient"]["patient_id"]
    headers = {"Authorization": f"Bearer {guest['access_token']}"}

    png_bytes = _make_sample_png()
    up1 = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("verified_rx.png", png_bytes, "image/png")},
    )
    assert up1.status_code == 201
    doc1_id = up1.json()["document_id"]

    proc1 = client.post(f"/prescriptions/{doc1_id}/process", headers=headers)
    assert proc1.status_code == 200
    ver1 = client.put(
        f"/prescriptions/{doc1_id}/verify",
        headers=headers,
        json={
            "hospital_name": "SSKM Hospital",
            "visit_date": "2025-05-01",
            "diagnosis": "Viral fever",
            "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg"}],
            "tests": [],
            "confirmed": True,
            "action": "verify",
        },
    )
    assert ver1.status_code == 200

    # Also upload an unverified pending document
    up2 = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("pending_rx.png", png_bytes, "image/png")},
    )
    assert up2.status_code == 201
    doc2_id = up2.json()["document_id"]

    patient_upload_dir = tmp_path / "uploads" / f"patient_{patient_id}"
    assert len(list(patient_upload_dir.iterdir())) == 2

    # wipe_records=False keeps PrescriptionDocument rows and files
    soft = client.delete("/memory?wipe_records=false", headers=headers)
    assert soft.status_code == 200
    assert client.get(f"/prescriptions/{doc1_id}", headers=headers).status_code == 200
    assert len(list(patient_upload_dir.iterdir())) == 2

    # wipe_records=True deletes PrescriptionDocument rows, visits, allergies, and files on disk
    hard = client.delete("/memory?wipe_records=true", headers=headers)
    assert hard.status_code == 200
    assert hard.json()["records_wiped"] is True

    assert client.get(f"/prescriptions/{doc1_id}", headers=headers).status_code == 404
    assert client.get(f"/prescriptions/{doc2_id}", headers=headers).status_code == 404
    assert client.get("/visits", headers=headers).json() == []
    assert client.get("/patients/me", headers=headers).json()["allergies"] == []
    assert not patient_upload_dir.exists()

    db = database_mod.SessionLocal()
    try:
        remaining = (
            db.query(PrescriptionDocument)
            .filter(PrescriptionDocument.patient_id == patient_id)
            .count()
        )
        assert remaining == 0
    finally:
        db.close()
