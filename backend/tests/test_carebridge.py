from datetime import datetime, timedelta, timezone
from io import BytesIO
import json as _json
from pathlib import Path
import re
import sqlite3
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
import app.services.email_service as email_mod
import app.services.groq_extractor as groq_mod
import app.services.hospital_provider as hospital_mod
import app.services.memory as memory_mod
import app.services.paddle_ocr as paddle_ocr_mod
import app.services.rate_limit as rate_limit_mod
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
    monkeypatch.setenv("BREVO_API_KEY", "test-brevo-api-key-secret")
    monkeypatch.setenv("BREVO_SENDER_EMAIL", "no-reply@carebridge-test.org")
    monkeypatch.setenv("BREVO_SENDER_NAME", "CareBridge")
    monkeypatch.setenv("OTP_HMAC_SECRET", "test-hmac-secret-key-123456")
    monkeypatch.setenv("OTP_RESEND_COOLDOWN_SECONDS", "60")
    monkeypatch.setenv("OTP_EXPIRY_SECONDS", "300")
    monkeypatch.setenv("OTP_MAX_ATTEMPTS", "5")
    monkeypatch.setenv("RATE_LIMIT_MAX_REQUESTS", "10")
    get_settings.cache_clear()
    rate_limit_mod.reset_rate_limits()
    hospital_mod.clear_hospital_cache()

    sent_emails = []
    brevo_state = {"mode": "ok"}

    class FakeBrevoResponse:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload

        def json(self):
            return self._payload

    class FakeBrevoHttpxClient:
        def __init__(self, *args, **kwargs):
            del args, kwargs

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            mode = brevo_state["mode"]
            if mode == "timeout":
                raise httpx.TimeoutException("Timed out")
            if mode == "network_error":
                raise httpx.RequestError("DNS failure")
            if mode == "invalid_key":
                return FakeBrevoResponse(401, {"code": "unauthorized", "message": "Key not found"})
            if mode == "unverified_sender":
                return FakeBrevoResponse(
                    400,
                    {"code": "invalid_parameter", "message": "Sender is not valid or not authorized"},
                )
            if mode == "rate_limit":
                return FakeBrevoResponse(429, {"code": "too_many_requests", "message": "Rate limit"})

            body = json or {}
            text_content = body.get("textContent") or ""
            html_content = body.get("htmlContent") or ""
            match = re.search(r"\b(\d{6})\b", text_content)
            sent_emails.append(
                {
                    "url": url,
                    "api_key": (headers or {}).get("api-key"),
                    "sender": body.get("sender"),
                    "to": (body.get("to") or [{}])[0].get("email"),
                    "subject": body.get("subject"),
                    "text": text_content,
                    "html": html_content,
                    "otp": match.group(1) if match else None,
                }
            )
            return FakeBrevoResponse(201, {"messageId": f"<msg-{len(sent_emails)}@brevo.test>"})

    monkeypatch.setattr(email_mod.httpx, "Client", FakeBrevoHttpxClient)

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
        c.sent_emails = sent_emails
        c.brevo_state = brevo_state
        yield c


def _register_and_verify(client: TestClient, *, name: str, phone: str, email: str, password: str) -> dict:
    reg = client.post(
        "/auth/register",
        json={
            "name": name,
            "phone": phone,
            "email": email,
            "password": password,
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201
    ch = reg.json()
    assert ch["status"] == "otp_required"
    assert "access_token" not in ch
    otp = client.sent_emails[-1]["otp"]
    assert otp is not None and len(otp) == 6

    ver = client.post(
        "/auth/verify-login-otp",
        json={"challenge_id": ch["challenge_id"], "otp": otp},
    )
    assert ver.status_code == 200
    return ver.json()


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
            return FakeHttpResponse(_json.dumps(groq_payload))

    monkeypatch.setattr(paddle_ocr_mod, "PaddleOCRClient", FakePaddleOCRClient)
    monkeypatch.setattr(groq_mod.httpx, "Client", FakeGroqHttpxClient)
    monkeypatch.setattr(summary_mod.httpx, "Client", FakeGroqHttpxClient)


def test_two_step_login_otp_lifecycle_rate_limits_and_logout(client: TestClient, monkeypatch):
    from app.models import AuthSession, LoginOTP, Patient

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
            "email": "asha.patient@example.com",
            "password": "mysecretpassword",
            "consent_accepted": False,
        },
    )
    assert no_consent.status_code == 400

    # Register & verify initial email OTP
    auth_data = _register_and_verify(
        client,
        name="Asha Patient",
        phone="01800000001",
        email="asha.patient@example.com",
        password="mysecretpassword",
    )
    assert auth_data["patient"]["consent_accepted"] is True
    assert auth_data["patient"]["email_verified"] is True

    # Password stored as bcrypt hash
    with client.db_session_factory() as db:
        stored = db.query(Patient).filter(Patient.phone == "01800000001").first()
        assert stored is not None
        assert stored.password_hash.startswith("$2")
        # Clear initial session for clean session-count assertions
        db.query(AuthSession).delete()
        db.commit()

    # Wrong password & unknown user both return generic 401 error (no enumeration)
    wrong_pw = client.post(
        "/auth/login",
        json={"identifier": "asha.patient@example.com", "password": "wrongpassword"},
    )
    unknown_user = client.post(
        "/auth/login",
        json={"identifier": "nobody@example.com", "password": "wrongpassword"},
    )
    assert wrong_pw.status_code == 401
    assert unknown_user.status_code == 401
    assert wrong_pw.json()["detail"] == unknown_user.json()["detail"] == "Invalid credentials."

    # Correct password with phone or email issues OTP challenge WITHOUT creating AuthSession
    login_res = client.post(
        "/auth/login",
        json={"identifier": "01800000001", "password": "mysecretpassword"},
    )
    assert login_res.status_code == 200
    ch = login_res.json()
    assert ch["status"] == "otp_required"
    assert ch["challenge_id"]
    assert ch["expires_in"] == 300
    assert "access_token" not in ch
    assert client.sent_emails[-1]["url"] == "https://api.brevo.com/v3/smtp/email"
    assert client.sent_emails[-1]["api_key"] == "test-brevo-api-key-secret"
    assert client.sent_emails[-1]["to"] == "asha.patient@example.com"
    assert client.sent_emails[-1]["sender"]["email"] == "no-reply@carebridge-test.org"
    otp_1 = client.sent_emails[-1]["otp"]

    with client.db_session_factory() as db:
        assert db.query(AuthSession).count() == 0

    # Incorrect OTP fails and creates no session
    bad_otp = client.post(
        "/auth/verify-login-otp",
        json={"challenge_id": ch["challenge_id"], "otp": "000000" if otp_1 != "000000" else "999999"},
    )
    assert bad_otp.status_code == 400
    with client.db_session_factory() as db:
        assert db.query(AuthSession).count() == 0

    # Resend cooldown blocks immediate resend with 429
    too_soon = client.post(
        "/auth/resend-login-otp",
        json={"challenge_id": ch["challenge_id"]},
    )
    assert too_soon.status_code == 429
    assert "Retry-After" in too_soon.headers

    # Advance last_sent_at past cooldown -> resend succeeds and invalidates old OTP
    with client.db_session_factory() as db:
        row = db.query(LoginOTP).filter(LoginOTP.challenge_id == ch["challenge_id"]).first()
        row.last_sent_at = datetime.now(timezone.utc) - timedelta(seconds=65)
        db.commit()

    resent = client.post(
        "/auth/resend-login-otp",
        json={"challenge_id": ch["challenge_id"]},
    )
    assert resent.status_code == 200
    otp_2 = client.sent_emails[-1]["otp"]

    if otp_1 != otp_2:
        assert (
            client.post(
                "/auth/verify-login-otp",
                json={"challenge_id": ch["challenge_id"], "otp": otp_1},
            ).status_code
            == 400
        )

    # Correct OTP verifies, creates session, and grants access
    verified = client.post(
        "/auth/verify-login-otp",
        json={"challenge_id": ch["challenge_id"], "otp": otp_2},
    )
    assert verified.status_code == 200
    token = verified.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/patients/me", headers=headers).status_code == 200

    # Reusing the same OTP must fail atomically
    reused = client.post(
        "/auth/verify-login-otp",
        json={"challenge_id": ch["challenge_id"], "otp": otp_2},
    )
    assert reused.status_code == 400

    # Logout revokes session
    assert client.post("/auth/logout", headers=headers).status_code == 200
    assert client.get("/patients/me", headers=headers).status_code == 401

    # Expired OTP rejected
    rate_limit_mod.reset_rate_limits()
    login_exp = client.post(
        "/auth/login",
        json={"identifier": "asha.patient@example.com", "password": "mysecretpassword"},
    )
    assert login_exp.status_code == 200
    exp_ch = login_exp.json()["challenge_id"]
    exp_otp = client.sent_emails[-1]["otp"]
    with client.db_session_factory() as db:
        row = db.query(LoginOTP).filter(LoginOTP.challenge_id == exp_ch).first()
        row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
        db.commit()
    assert (
        client.post(
            "/auth/verify-login-otp",
            json={"challenge_id": exp_ch, "otp": exp_otp},
        ).status_code
        == 400
    )

    # Attempt limit locks challenge even if valid OTP submitted afterwards
    rate_limit_mod.reset_rate_limits()
    login_lock = client.post(
        "/auth/login",
        json={"identifier": "asha.patient@example.com", "password": "mysecretpassword"},
    )
    lock_ch = login_lock.json()["challenge_id"]
    lock_otp = client.sent_emails[-1]["otp"]
    wrong_code = "111111" if lock_otp != "111111" else "222222"
    for _ in range(5):
        r = client.post(
            "/auth/verify-login-otp",
            json={"challenge_id": lock_ch, "otp": wrong_code},
        )
        assert r.status_code == 400
    assert (
        client.post(
            "/auth/verify-login-otp",
            json={"challenge_id": lock_ch, "otp": lock_otp},
        ).status_code
        == 400
    )

    # Brevo failure modes (invalid key, unverified sender, network failure, timeout) never leak keys or create sessions
    for mode, expected_snippet in [
        ("invalid_key", "authentication"),
        ("unverified_sender", "sender"),
        ("network_error", "reach"),
        ("timeout", "timed out"),
    ]:
        rate_limit_mod.reset_rate_limits()
        client.brevo_state["mode"] = mode
        failed_mail = client.post(
            "/auth/login",
            json={"identifier": "asha.patient@example.com", "password": "mysecretpassword"},
        )
        assert failed_mail.status_code == 502
        detail = failed_mail.json()["detail"].lower()
        assert expected_snippet in detail
        assert "test-brevo-api-key-secret" not in detail
    client.brevo_state["mode"] = "ok"

    # Per-patient OTP send rate limit returns 429 after max requests
    rate_limit_mod.reset_rate_limits()
    for _ in range(10):
        ok = client.post(
            "/auth/login",
            json={"identifier": "asha.patient@example.com", "password": "mysecretpassword"},
        )
        assert ok.status_code == 200
    patient_rate_limited = client.post(
        "/auth/login",
        json={"identifier": "asha.patient@example.com", "password": "mysecretpassword"},
    )
    assert patient_rate_limited.status_code == 429

    # Login rate limit on failed attempts returns 429 after max requests
    rate_limit_mod.reset_rate_limits()
    for _ in range(10):
        client.post(
            "/auth/login",
            json={"identifier": "asha.patient@example.com", "password": "wrongpassword"},
        )
    rate_limited = client.post(
        "/auth/login",
        json={"identifier": "asha.patient@example.com", "password": "wrongpassword"},
    )
    assert rate_limited.status_code == 429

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


def test_existing_patient_safe_email_enrollment_and_data_preservation(client: TestClient, tmp_path):
    from sqlalchemy import create_engine
    from app.database import migrate_database
    from app.models import Allergy, AuthSession, MedicalTest, Medicine, Patient, Visit

    # 1) Verify migrate_database safely adds email + email_verified to a legacy DB without deleting rows
    legacy_db = tmp_path / "legacy.db"
    con = sqlite3.connect(str(legacy_db))
    con.execute(
        """CREATE TABLE patients (
            patient_id INTEGER PRIMARY KEY,
            patient_code VARCHAR(32) UNIQUE NOT NULL,
            name VARCHAR(120) NOT NULL,
            date_of_birth DATE,
            phone VARCHAR(32) UNIQUE NOT NULL,
            password_hash VARCHAR(128) NOT NULL,
            blood_group VARCHAR(16),
            preferred_language VARCHAR(8) NOT NULL,
            next_follow_up_note VARCHAR(120),
            consent_accepted BOOLEAN NOT NULL,
            consented_at DATETIME,
            created_at DATETIME NOT NULL
        )"""
    )
    con.execute(
        "INSERT INTO patients VALUES (1, 'CB-999', 'Legacy Patient', NULL, '01700000999', 'hashval', 'O+', 'en', NULL, 1, '2026-01-01', '2026-01-01')"
    )
    con.commit()
    con.close()

    legacy_engine = create_engine(
        f"sqlite:///{legacy_db.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    migrate_database(legacy_engine)
    con2 = sqlite3.connect(str(legacy_db))
    cols = [c[1] for c in con2.execute("PRAGMA table_info(patients)").fetchall()]
    row = con2.execute(
        "SELECT patient_id, patient_code, email, email_verified, consent_accepted FROM patients WHERE patient_id=1"
    ).fetchone()
    con2.close()
    assert "email" in cols and "email_verified" in cols
    assert row == (1, "CB-999", None, 0, 1)

    # 2) Seeded CB-001 (existing patient without verified email) must go through safe email enrollment
    with client.db_session_factory() as db:
        cb001 = db.query(Patient).filter(Patient.patient_code == "CB-001").first()
        assert cb001 is not None
        assert cb001.email is None
        assert cb001.email_verified is False
        orig_id = cb001.patient_id
        orig_hash = cb001.password_hash
        orig_visits = db.query(Visit).filter(Visit.patient_id == orig_id).count()
        orig_allergies = db.query(Allergy).filter(Allergy.patient_id == orig_id).count()
        assert orig_visits == 4
        assert orig_allergies == 1

    login_step = client.post(
        "/auth/login",
        json={"identifier": "01711000001", "password": "carebridge"},
    )
    assert login_step.status_code == 200
    body = login_step.json()
    assert body["status"] == "email_enrollment_required"
    assert body["enrollment_token"]

    enroll_start = client.post(
        "/auth/enroll-email/start",
        json={
            "enrollment_token": body["enrollment_token"],
            "email": "mr.rahman.demo@example.com",
        },
    )
    assert enroll_start.status_code == 200
    ch_id = enroll_start.json()["challenge_id"]
    otp = client.sent_emails[-1]["otp"]

    # Also test duplicate email prevention when another account registers/owns the email
    dup_reg = client.post(
        "/auth/register",
        json={
            "name": "Duplicate Email User",
            "phone": "01899887766",
            "email": "other.user@example.com",
            "password": "testpassword123",
            "consent_accepted": True,
        },
    )
    assert dup_reg.status_code == 201
    assert (
        client.post(
            "/auth/verify-login-otp",
            json={"challenge_id": dup_reg.json()["challenge_id"], "otp": client.sent_emails[-1]["otp"]},
        ).status_code
        == 200
    )

    # Second patient trying to register with same email gets 409
    dup_conflict = client.post(
        "/auth/register",
        json={
            "name": "Dup Conflict",
            "phone": "01899887700",
            "email": "other.user@example.com",
            "password": "testpassword123",
            "consent_accepted": True,
        },
    )
    assert dup_conflict.status_code == 409

    verified = client.post(
        "/auth/verify-login-otp",
        json={"challenge_id": ch_id, "otp": otp},
    )
    assert verified.status_code == 200
    assert verified.json()["patient"]["patient_id"] == orig_id
    assert verified.json()["patient"]["email"] == "mr.rahman.demo@example.com"
    assert verified.json()["patient"]["email_verified"] is True

    # Confirm all medical records, password hash, consent, and Geniffy space are preserved
    with client.db_session_factory() as db:
        after = db.query(Patient).filter(Patient.patient_id == orig_id).first()
        assert after.password_hash == orig_hash
        assert after.consent_accepted is True
        assert db.query(Visit).filter(Visit.patient_id == orig_id).count() == orig_visits
        assert db.query(Allergy).filter(Allergy.patient_id == orig_id).count() == orig_allergies
        assert db.query(Medicine).count() >= 4
        assert db.query(MedicalTest).count() >= 5
        assert db.query(AuthSession).filter(AuthSession.patient_id == orig_id).count() >= 1


def test_hospital_a_to_hospital_b_continuity_and_clash_flag(client: TestClient, monkeypatch):
    from app.seed import seed_demo_data

    auth_data = _register_and_verify(
        client,
        name="Synthetic Patient",
        phone="01811223344",
        email="synthetic.patient@example.com",
        password="testpassword123",
    )
    patient_id = auth_data["patient"]["patient_id"]
    token = auth_data["access_token"]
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
        EmailEnrollmentSession,
        LoginOTP,
        Patient,
        PrescriptionDocument,
        Visit,
    )

    auth_data = _register_and_verify(
        client,
        name="Forget Me Patient",
        phone="01955667788",
        email="forget.me@example.com",
        password="forgetmepass1",
    )
    patient_id = auth_data["patient"]["patient_id"]
    token = auth_data["access_token"]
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

    # Verify DB records, OTPs, sessions, and patient are completely removed
    with client.db_session_factory() as db:
        assert db.query(Patient).filter(Patient.patient_id == patient_id).first() is None
        assert db.query(AuthSession).filter(AuthSession.patient_id == patient_id).count() == 0
        assert db.query(LoginOTP).filter(LoginOTP.patient_id == patient_id).count() == 0
        assert db.query(EmailEnrollmentSession).filter(EmailEnrollmentSession.patient_id == patient_id).count() == 0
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
            json={"identifier": "01955667788", "password": "forgetmepass1"},
        ).status_code
        == 401
    )


def test_demo_hospital_dataset_all_wb_cities_filter_manual_and_visit_flow(
    client: TestClient, monkeypatch
):
    from app.models import Hospital, Visit
    from app.services.hospital_dataset import DEMO_HOSPITALS

    auth_data = _register_and_verify(
        client,
        name="Dataset Patient",
        phone="01977889900",
        email="dataset@example.com",
        password="datasetpass1",
    )
    patient_id = auth_data["patient"]["patient_id"]
    headers = {"Authorization": f"Bearer {auth_data['access_token']}"}

    # Ensure no external HTTP calls can happen inside hospital discovery or visit/hospital selection
    import app.services.hospital_provider as hospital_provider_mod
    import app.routes.hospitals as hospitals_route_mod

    assert not hasattr(hospital_provider_mod, "httpx")
    assert not hasattr(hospitals_route_mod, "httpx")

    def _forbid_external_http(*args, **kwargs):
        raise AssertionError("Hospital dataset endpoints must not perform external HTTP requests")

    monkeypatch.setattr(httpx.Client, "get", _forbid_external_http, raising=False)
    monkeypatch.setattr(httpx.Client, "post", _forbid_external_http, raising=False)

    # 1. Authentication still required on hospital endpoints
    assert client.get("/api/hospitals/cities").status_code == 401

    # 2. Global dataset invariants: unique hospital_id, non-blank names, valid types
    ids = [h.hospital_id for h in DEMO_HOSPITALS]
    assert len(ids) == len(set(ids))
    assert all(h.hospital_name.strip() == h.hospital_name and h.hospital_name for h in DEMO_HOSPITALS)

    # 3. West Bengal supported cities check
    cities_res = client.get("/api/hospitals/cities", headers=headers)
    assert cities_res.status_code == 200
    state_map = {g["state"]: g["cities"] for g in cities_res.json()["states"]}
    assert "West Bengal" in state_map
    assert set(["Durgapur", "Kalyani", "Kolkata", "Siliguri"]).issubset(set(state_map["West Bengal"]))
    # Curated extra prototype cities also present without adding every state/city
    assert "New Delhi" in state_map.get("Delhi", [])
    assert "Mumbai" in state_map.get("Maharashtra", [])
    assert "Bengaluru" in state_map.get("Karnataka", [])
    assert "Chennai" in state_map.get("Tamil Nadu", [])
    assert "Hyderabad" in state_map.get("Telangana", [])

    # 4. Verify each of the 4 West Bengal cities: alphabetical ordering, expected entries, localities
    for wb_city, min_count, required_names in [
        (
            "Kolkata",
            29,
            [
                "Apollo Multispeciality Hospitals",
                "IPGME&R and SSKM Hospital",
                "Medical College and Hospital, Kolkata",
                "NRS Medical College and Hospital",
                "R.G. Kar Medical College and Hospital",
                "Calcutta National Medical College and Hospital",
                "Chittaranjan National Cancer Institute",
                "Narayana RN Tagore Hospital",
                "Kothari Medical Centre",
            ],
        ),
        (
            "Kalyani",
            9,
            [
                "All India Institute of Medical Sciences (AIIMS), Kalyani",
                "College of Medicine & JNM Hospital",
                "Gandhi Memorial Hospital",
                "ESI Hospital, Kalyani",
                "SNR Carnival Hospital",
            ],
        ),
        (
            "Durgapur",
            8,
            [
                "The Mission Hospital",
                "Healthworld Hospitals",
                "IQ City Medical College Hospital",
                "Gouri Devi Institute of Medical Sciences & Hospital",
                "Durgapur Steel Plant Main Hospital",
                "Sanaka Hospital (Shri Ramkrishna Institute of Medical Sciences)",
                "Durgapur Sub-Divisional Hospital",
            ],
        ),
        (
            "Siliguri",
            6,
            [
                "Neotia Getwel Multispecialty Hospital",
                "Manipal Hospitals, Siliguri",
                "Desun Hospital, Siliguri",
                "North Bengal Medical College & Hospital",
                "North Bengal Neuro Centre",
                "Siliguri District Hospital",
            ],
        ),
    ]:
        res = client.get(
            "/api/hospitals",
            params={"state": "West Bengal", "city": wb_city},
            headers=headers,
        )
        assert res.status_code == 200
        body = res.json()
        assert body["total"] >= min_count
        returned_names = [h["hospital_name"] for h in body["hospitals"]]
        assert returned_names == sorted(returned_names, key=str.lower)
        for req_name in required_names:
            assert req_name in returned_names

    # Verify critical localities preserved for outer-city hospitals
    slg_items = client.get(
        "/api/hospitals",
        params={"state": "West Bengal", "city": "Siliguri"},
        headers=headers,
    ).json()["hospitals"]
    nbmc = next(h for h in slg_items if h["hospital_name"] == "North Bengal Medical College & Hospital")
    assert nbmc["locality"] == "Sushrutanagar, near Siliguri"
    assert nbmc["hospital_type"] == "government"

    dgp_items = client.get(
        "/api/hospitals",
        params={"state": "West Bengal", "city": "Durgapur"},
        headers=headers,
    ).json()["hospitals"]
    gouri = next(
        h for h in dgp_items if h["hospital_name"] == "Gouri Devi Institute of Medical Sciences & Hospital"
    )
    sanaka = next(h for h in dgp_items if h["hospital_name"].startswith("Sanaka Hospital"))
    assert gouri["locality"] == "Rajbandh, near Durgapur"
    assert sanaka["locality"] == "Malandighi, Kanksa, near Durgapur"

    # 5. Search/filter by hospital name & locality
    kol_search = client.get(
        "/api/hospitals/search",
        params={"state": "West Bengal", "city": "Kolkata", "query": "Salt Lake"},
        headers=headers,
    )
    assert kol_search.status_code == 200
    assert kol_search.json()["total"] == 1
    assert kol_search.json()["hospitals"][0]["hospital_name"] == "Manipal Hospitals Broadway, Salt Lake"

    # 6. City with no configured hospitals returns empty cleanly so manual entry still works
    unlisted_res = client.get(
        "/api/hospitals",
        params={"state": "West Bengal", "city": "Asansol"},
        headers=headers,
    )
    assert unlisted_res.status_code == 200
    assert unlisted_res.json()["total"] == 0
    assert unlisted_res.json()["hospitals"] == []

    # GPS nearby route must no longer be active
    assert (
        client.get(
            "/api/hospitals/nearby",
            params={"latitude": 22.57, "longitude": 88.36},
            headers=headers,
        ).status_code
        == 404
    )

    # 7. Hospital selection deduplicates without creating visits prematurely
    sskm = next(
        h
        for h in client.get(
            "/api/hospitals",
            params={"state": "West Bengal", "city": "Kolkata", "query": "SSKM"},
            headers=headers,
        ).json()["hospitals"]
    )
    sel1 = client.post(
        "/api/hospitals/select",
        headers=headers,
        json={
            "provider": sskm["provider"],
            "provider_place_id": sskm["provider_place_id"],
            "name": sskm["hospital_name"],
            "facility_type": sskm["facility_type"],
            "address": sskm["locality"],
            "city": sskm["city"],
            "state": sskm["state"],
        },
    )
    assert sel1.status_code == 200
    cat_id = sel1.json()["id"]

    sel2 = client.post(
        "/api/hospitals/select",
        headers=headers,
        json={
            "provider": sskm["provider"],
            "provider_place_id": sskm["provider_place_id"],
            "name": sskm["hospital_name"],
            "facility_type": sskm["facility_type"],
            "city": sskm["city"],
            "state": sskm["state"],
        },
    )
    assert sel2.status_code == 200
    assert sel2.json()["id"] == cat_id

    with client.db_session_factory() as db:
        assert db.query(Hospital).count() == 1
        assert db.query(Visit).filter(Visit.patient_id == patient_id).count() == 0

    # 8. Blank manual hospital names rejected; extra spaces trimmed cleanly
    blank_visit = client.post(
        "/visits",
        headers=headers,
        json={
            "hospital_name": "   ",
            "visit_date": "2026-12-12",
            "medicines": [],
            "tests": [],
            "allergies": [],
        },
    )
    assert blank_visit.status_code == 422

    manual_visit = client.post(
        "/visits",
        headers=headers,
        json={
            "hospital_name": "   Other   Not   Listed   Care  ",
            "visit_date": "2026-12-12",
            "diagnosis": "Routine check",
            "medicines": [],
            "tests": [],
            "allergies": [],
        },
    )
    assert manual_visit.status_code == 201
    assert manual_visit.json()["hospital_name"] == "Other Not Listed Care"
    assert manual_visit.json()["hospital_id"] is None

    linked_visit = client.post(
        "/visits",
        headers=headers,
        json={
            "hospital_id": cat_id,
            "hospital_name": sskm["hospital_name"],
            "visit_date": "2026-12-13",
            "diagnosis": "Fever",
            "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg"}],
            "tests": [],
            "allergies": [],
        },
    )
    assert linked_visit.status_code == 201
    assert linked_visit.json()["hospital_id"] == cat_id
    assert linked_visit.json()["hospital"]["name"] == "IPGME&R and SSKM Hospital"


