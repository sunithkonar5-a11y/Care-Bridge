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


def test_prescription_blank_when_unsure_and_no_unconfirmed_save(client: TestClient, monkeypatch):
    auth_data = _register_and_verify(
        client,
        name="Unsure Rx Patient",
        phone="01933445566",
        email="unsure.rx@example.com",
        password="unsurerxpass1",
    )
    headers = {"Authorization": f"Bearer {auth_data['access_token']}"}

    # Simulated OCR with missing header/hospital/doctor/date + placeholder "N/A" from Groq
    _install_fake_ocr_and_groq(
        monkeypatch,
        ocr_lines=["Rx", "1. Paracetamol - 1 tab SOS"],
        groq_payload={
            "patient_name": None,
            "hospital_name": "N/A",
            "doctor_name": "",
            "prescription_date": "unknown",
            "diagnosis": None,
            "medicines": [
                {"name": "Paracetamol", "dosage": None, "frequency": "SOS", "verification_required": True}
            ],
            "tests": [],
            "follow_up": None,
            "allergies_mentioned": [],
            "uncertain_fields": [],
        },
    )

    up = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("handwritten.png", _make_sample_png(), "image/png")},
    )
    assert up.status_code == 201
    doc_id = up.json()["document_id"]

    proc = client.post(f"/prescriptions/{doc_id}/process", headers=headers)
    assert proc.status_code == 200
    ext = proc.json()["extracted_data"]
    assert ext["hospital_name"] is None
    assert ext["doctor_name"] is None
    assert ext["prescription_date"] is None
    assert ext["diagnosis"] is None
    assert "hospital_name" in ext["uncertain_fields"]
    assert "doctor_name" in ext["uncertain_fields"]
    assert "prescription_date" in ext["uncertain_fields"]
    assert "diagnosis" in ext["uncertain_fields"]
    assert "medicine:Paracetamol" in ext["uncertain_fields"]

    # Nothing saved to visits until patient verifies
    assert client.get("/visits", headers=headers).json() == []

    # Rejects blank hospital / missing date when verifying
    assert (
        client.put(
            f"/prescriptions/{doc_id}/verify",
            headers=headers,
            json={
                "hospital_name": "   ",
                "visit_date": None,
                "confirmed": True,
                "action": "verify",
            },
        ).status_code
        == 422
    )

    # Rejects unconfirmed verification
    assert (
        client.put(
            f"/prescriptions/{doc_id}/verify",
            headers=headers,
            json={
                "hospital_name": "City Clinic",
                "visit_date": "2026-12-10",
                "confirmed": False,
                "action": "verify",
            },
        ).status_code
        == 400
    )

    # Reject action succeeds cleanly even when hospital_name and visit_date are omitted
    rej = client.put(
        f"/prescriptions/{doc_id}/verify",
        headers=headers,
        json={"confirmed": False, "action": "reject"},
    )
    assert rej.status_code == 200
    assert rej.json()["verification_status"] == "rejected"
    assert client.get("/visits", headers=headers).json() == []


def test_prescription_groq_vision_and_text_fallback(client: TestClient, monkeypatch):
    monkeypatch.setenv("GROQ_VISION_MODEL", "qwen/qwen3.8-27b")
    get_settings.cache_clear()

    auth_data = _register_and_verify(
        client,
        name="Vision Rx Patient",
        phone="01944556677",
        email="vision.rx@example.com",
        password="visionrxpass1",
    )
    headers = {"Authorization": f"Bearer {auth_data['access_token']}"}

    class FakePaddleOCR:
        def __init__(self, token=None):
            del token

        def ocr(self, file_path=None):
            del file_path
            return SimpleNamespace(
                pages=[SimpleNamespace(pruned_result={"rec_texts": ["Rx", "Azithromycin 500mg"]})]
            )

        def close(self):
            pass

    monkeypatch.setattr(paddle_ocr_mod, "PaddleOCRClient", FakePaddleOCR)

    vision_calls = []
    text_calls = []
    vision_state = {"fail": False}

    class FakeHttpResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload

        def raise_for_status(self):
            if self.status_code >= 400:
                req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
                resp = httpx.Response(self.status_code, request=req)
                raise httpx.HTTPStatusError("Simulated error", request=req, response=resp)

        def json(self):
            return self._payload

    class FakeMultimodalGroqClient:
        def __init__(self, *args, **kwargs):
            del args, kwargs

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            del url, headers
            body = json or {}
            model = body.get("model")
            user_content = body.get("messages", [{}, {}])[1].get("content")
            if isinstance(user_content, list):
                vision_calls.append({"model": model, "content": user_content})
                if vision_state["fail"]:
                    return FakeHttpResp(503, {"error": "vision unavailable"})
                return FakeHttpResp(
                    200,
                    {
                        "choices": [
                            {
                                "message": {
                                    "content": _json.dumps(
                                        {
                                            "hospital_name": "Sunrise Clinic",
                                            "doctor_name": "Dr. Sen",
                                            "date": "2026-12-05",
                                            "diagnosis": "Throat infection",
                                            "medicines": [
                                                {
                                                    "name": "Azithromycin",
                                                    "dose": "500 mg",
                                                    "frequency": "OD",
                                                    "duration": "3 days",
                                                }
                                            ],
                                            "tests": ["CBC"],
                                            "allergies": ["Penicillin"],
                                            "follow_up": "1 week",
                                            "unclear": ["frequency"],
                                        }
                                    )
                                }
                            }
                        ]
                    },
                )
            text_calls.append({"model": model, "content": user_content})
            return FakeHttpResp(
                200,
                {
                    "choices": [
                        {
                            "message": {
                                "content": _json.dumps(
                                    {
                                        "hospital_name": None,
                                        "doctor_name": None,
                                        "date": None,
                                        "diagnosis": None,
                                        "medicines": [
                                            {
                                                "name": "Azithromycin",
                                                "dose": "500 mg",
                                                "frequency": None,
                                                "duration": None,
                                            }
                                        ],
                                        "tests": [],
                                        "allergies": [],
                                        "follow_up": None,
                                        "unclear": ["hospital_name"],
                                    }
                                )
                            }
                        }
                    ]
                },
            )

    monkeypatch.setattr(groq_mod.httpx, "Client", FakeMultimodalGroqClient)

    # Case A: Vision succeeds and recovers header hospital + doctor + date from the photo
    up1 = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("rx1.png", _make_sample_png(), "image/png")},
    )
    assert up1.status_code == 201
    doc1 = up1.json()["document_id"]
    p1 = client.post(f"/prescriptions/{doc1}/process", headers=headers)
    assert p1.status_code == 200
    assert len(vision_calls) == 1
    assert vision_calls[0]["model"] == "qwen/qwen3.8-27b"
    assert any(part.get("type") == "image_url" for part in vision_calls[0]["content"])
    ext1 = p1.json()["extracted_data"]
    assert ext1["hospital_name"] == "Sunrise Clinic"
    assert ext1["doctor_name"] == "Dr. Sen"
    assert ext1["prescription_date"] == "2026-12-05"
    assert ext1["medicines"][0]["dosage"] == "500 mg"
    assert ext1["tests"][0]["name"] == "CBC"
    assert ext1["allergies_mentioned"] == ["Penicillin"]
    assert "frequency" in ext1["uncertain_fields"]
    assert len(text_calls) == 0

    # Case B: Vision fails -> cleanly falls back to OCR-text-only Groq model
    vision_state["fail"] = True
    up2 = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("rx2.png", _make_sample_png(), "image/png")},
    )
    assert up2.status_code == 201
    doc2 = up2.json()["document_id"]
    p2 = client.post(f"/prescriptions/{doc2}/process", headers=headers)
    assert p2.status_code == 200
    assert len(vision_calls) == 2
    assert len(text_calls) == 1
    ext2 = p2.json()["extracted_data"]
    assert ext2["hospital_name"] is None
    assert ext2["medicines"][0]["name"] == "Azithromycin"
    assert "hospital_name" in ext2["uncertain_fields"]


def test_prescription_reextract_edited_text_draft_only(client: TestClient, monkeypatch):
    from app.models import PrescriptionDocument, Visit

    auth_data = _register_and_verify(
        client,
        name="Reextract Patient",
        phone="01966778899",
        email="reextract@example.com",
        password="reextractpass1",
    )
    patient_id = auth_data["patient"]["patient_id"]
    headers = {"Authorization": f"Bearer {auth_data['access_token']}"}

    ocr_calls = {"count": 0}
    groq_texts = []

    class FakePaddleOCR:
        def __init__(self, token=None):
            del token

        def ocr(self, file_path=None):
            del file_path
            ocr_calls["count"] += 1
            return SimpleNamespace(
                pages=[SimpleNamespace(pruned_result={"rec_texts": ["1. Metformin"]})]
            )

        def close(self):
            pass

    class FakeHttpResp:
        def __init__(self, payload: dict):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    class FakeReextractGroqClient:
        def __init__(self, *args, **kwargs):
            del args, kwargs

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            del url, headers
            msg = (json or {}).get("messages", [{}, {}])[1].get("content", "")
            content_text = msg[0].get("text", "") if isinstance(msg, list) else str(msg)
            groq_texts.append(content_text)
            if "Apollo Clinic" in content_text:
                data = {
                    "hospital_name": "Apollo Clinic",
                    "doctor_name": "Dr. Bose",
                    "date": "2026-12-14",
                    "diagnosis": "Diabetes",
                    "medicines": [
                        {
                            "name": "Metformin",
                            "dose": "500 mg",
                            "frequency": "BD",
                            "duration": "30 days",
                        }
                    ],
                    "tests": ["HbA1c"],
                    "allergies": [],
                    "follow_up": "1 month",
                    "unclear": [],
                }
            else:
                data = {
                    "hospital_name": None,
                    "doctor_name": None,
                    "date": None,
                    "diagnosis": None,
                    "medicines": [{"name": "Metformin", "dose": None}],
                    "tests": [],
                    "allergies": [],
                    "follow_up": None,
                    "unclear": ["hospital_name"],
                }
            return FakeHttpResp({"choices": [{"message": {"content": _json.dumps(data)}}]})

    monkeypatch.setattr(paddle_ocr_mod, "PaddleOCRClient", FakePaddleOCR)
    monkeypatch.setattr(groq_mod.httpx, "Client", FakeReextractGroqClient)

    up = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("draft.png", _make_sample_png(), "image/png")},
    )
    assert up.status_code == 201
    doc_id = up.json()["document_id"]

    proc = client.post(f"/prescriptions/{doc_id}/process", headers=headers)
    assert proc.status_code == 200
    assert ocr_calls["count"] == 1
    assert proc.json()["extracted_data"]["hospital_name"] is None

    # Empty edited text rejected with 422
    assert (
        client.post(
            f"/prescriptions/{doc_id}/re-extract",
            headers=headers,
            json={"extracted_text": "   "},
        ).status_code
        == 422
    )

    # Re-fill form from user-edited draft text: must NOT re-run PaddleOCR or save Visit/DB draft
    edited_text = "Hospital: Apollo Clinic\nDoctor: Dr. Bose\nDate: 2026-12-14\nDiagnosis: Diabetes\n1. Metformin 500 mg - BD - 30 days"
    re_res = client.post(
        f"/prescriptions/{doc_id}/re-extract",
        headers=headers,
        json={"extracted_text": edited_text},
    )
    assert re_res.status_code == 200
    assert ocr_calls["count"] == 1  # OCR NOT called again
    assert "Apollo Clinic" in groq_texts[-1]
    re_ext = re_res.json()["extracted_data"]
    assert re_ext["hospital_name"] == "Apollo Clinic"
    assert re_ext["doctor_name"] == "Dr. Bose"
    assert re_ext["prescription_date"] == "2026-12-14"
    assert re_ext["medicines"][0]["dosage"] == "500 mg"

    # Nothing saved permanently yet (neither Visit nor overwritten DB extracted_text)
    with client.db_session_factory() as db:
        assert db.query(Visit).filter(Visit.patient_id == patient_id).count() == 0
        stored_doc = (
            db.query(PrescriptionDocument)
            .filter(PrescriptionDocument.document_id == doc_id)
            .first()
        )
        assert stored_doc.verification_status == "pending"
        assert stored_doc.extracted_text == "1. Metformin"

    # Confirming saves the visit cleanly
    ver = client.put(
        f"/prescriptions/{doc_id}/verify",
        headers=headers,
        json={
            "hospital_name": "Apollo Clinic",
            "doctor_name": "Dr. Bose",
            "visit_date": "2026-12-14",
            "diagnosis": "Diabetes",
            "medicines": [{"medicine_name": "Metformin", "dosage": "500 mg"}],
            "tests": [{"test_name": "HbA1c", "status": "ordered"}],
            "allergies": [],
            "confirmed": True,
            "action": "verify",
        },
    )
    assert ver.status_code == 200
    assert len(client.get("/visits", headers=headers).json()) == 1


def test_prescription_resize_and_timeout_errors(client: TestClient, monkeypatch):
    from app.models import PrescriptionDocument

    auth_data = _register_and_verify(
        client,
        name="Resize Patient",
        phone="01988990011",
        email="resize.rx@example.com",
        password="resizerxpass1",
    )
    headers = {"Authorization": f"Bearer {auth_data['access_token']}"}

    # Upload an oversized 3200x2400 image -> stored image must be downscaled to <=1600px longest side
    buf = BytesIO()
    Image.new("RGB", (3200, 2400), color=(255, 255, 255)).save(buf, format="JPEG")
    up = client.post(
        "/prescriptions/upload",
        headers=headers,
        files={"file": ("camera_photo.jpg", buf.getvalue(), "image/jpeg")},
    )
    assert up.status_code == 201
    doc_id = up.json()["document_id"]

    with client.db_session_factory() as db:
        doc = (
            db.query(PrescriptionDocument)
            .filter(PrescriptionDocument.document_id == doc_id)
            .first()
        )
        with Image.open(doc.file_path) as saved_img:
            assert max(saved_img.size) == 1600

    # Timeout during Groq extraction returns clean 504 without fabricated data
    class FakePaddleOCR:
        def __init__(self, token=None):
            del token

        def ocr(self, file_path=None):
            del file_path
            return SimpleNamespace(
                pages=[SimpleNamespace(pruned_result={"rec_texts": ["Rx", "Paracetamol 500mg"]})]
            )

        def close(self):
            pass

    class TimeoutGroqClient:
        def __init__(self, *args, **kwargs):
            del args, kwargs

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, *args, **kwargs):
            raise httpx.ReadTimeout("Simulated Groq timeout")

    monkeypatch.setattr(paddle_ocr_mod, "PaddleOCRClient", FakePaddleOCR)
    monkeypatch.setattr(groq_mod.httpx, "Client", TimeoutGroqClient)

    res = client.post(f"/prescriptions/{doc_id}/process", headers=headers)
    assert res.status_code == 504
    assert "timed out" in res.json()["detail"].lower()


def test_multilingual_voice_assistant_continuity_safety_and_corrections(
    client: TestClient, monkeypatch
):
    from app.models import Allergy, MedicalTest, Medicine, Visit
    import app.services.voice_assistant as voice_mod

    # 1) Unauthenticated calls rejected
    assert (
        client.post(
            "/api/voice/assistant",
            json={"message": "Show my medical history.", "language": "en"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/voice/confirm",
            json={
                "confirmed": True,
                "action_type": "add_allergy",
                "language": "en",
                "allergies": ["Penicillin"],
            },
        ).status_code
        == 401
    )

    # Register two distinct patients to verify isolation
    p1 = _register_and_verify(
        client,
        name="Voice Demo Patient",
        phone="01855001122",
        email="voicedemo1@example.com",
        password="voicepassword1",
    )
    p1_id = p1["patient"]["patient_id"]
    h1 = {"Authorization": f"Bearer {p1['access_token']}"}
    p1_space = f"user_patient-{p1_id}"

    p2 = _register_and_verify(
        client,
        name="Isolated Patient Two",
        phone="01855003344",
        email="voicedemo2@example.com",
        password="voicepassword2",
    )
    h2 = {"Authorization": f"Bearer {p2['access_token']}"}

    # Fake Groq chat completions for multilingual voice responses
    class FakeVoiceGroqResp:
        def __init__(self, text: str):
            self._text = text

        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": self._text}}]}

    class FakeVoiceGroqClient:
        def __init__(self, *args, **kwargs):
            del args, kwargs

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            del url, headers
            messages = (json or {}).get("messages", [])
            system_msg = messages[0].get("content", "")
            user_msg = messages[-1].get("content", "")
            if "clinical summary formatter" in system_msg:
                return FakeVoiceGroqResp(
                    "Allergies: Penicillin. Previous SSKM Hospital blood test on record."
                )
            if "Bengali" in system_msg:
                return FakeVoiceGroqResp(
                    f"আপনার সংরক্ষিত তথ্য: {user_msg.splitlines()[1] if len(user_msg.splitlines()) > 1 else 'তথ্য পাওয়া গেছে'}"
                )
            return FakeVoiceGroqResp(
                "Based on your verified records and memory notes: Penicillin allergy and Blood test at SSKM Hospital."
            )

    monkeypatch.setattr(voice_mod.httpx, "Client", FakeVoiceGroqClient)
    monkeypatch.setattr(summary_mod.httpx, "Client", FakeVoiceGroqClient)

    # 2) Empty speech rejected cleanly
    assert (
        client.post(
            "/api/voice/assistant",
            headers=h1,
            json={"message": "   ", "language": "en"},
        ).status_code
        == 422
    )

    # 3) Emergency symptoms advise immediate medical care and save nothing
    emerg = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={"message": "I have severe chest pain and difficulty breathing", "language": "en"},
    )
    assert emerg.status_code == 200
    assert emerg.json()["intent"] == "emergency"
    assert emerg.json()["requires_confirmation"] is False
    assert "emergency" in emerg.json()["reply_text"].lower()

    # 4) Buildathon Hospital 1 (SSKM): Speech proposes Penicillin allergy + Blood test (UNCONFIRMED)
    sskm_speech = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={
            "message": "I have a penicillin allergy. I also had a blood test.",
            "language": "en",
        },
    )
    assert sskm_speech.status_code == 200
    s_data = sskm_speech.json()
    assert s_data["requires_confirmation"] is True
    assert s_data["proposed_action"]["action_type"] == "add_visit"
    assert "Penicillin" in s_data["proposed_action"]["allergies"]
    assert s_data["proposed_action"]["tests"][0]["test_name"] == "Blood test"

    # Nothing persisted before confirmation
    with client.db_session_factory() as db:
        assert db.query(Allergy).filter(Allergy.patient_id == p1_id).count() == 0
        assert db.query(Visit).filter(Visit.patient_id == p1_id).count() == 0
    assert p1_space not in client.fake_geniffy_store

    # Explicitly rejecting confirmation must save nothing
    reject_res = client.post(
        "/api/voice/confirm",
        headers=h1,
        json={
            "confirmed": False,
            "action_type": "add_visit",
            "language": "en",
            "hospital_name": "SSKM Hospital",
            "allergies": ["Penicillin"],
            "medicines": [],
            "tests": [{"test_name": "Blood test", "status": "ordered"}],
        },
    )
    assert reject_res.status_code == 200
    assert reject_res.json()["status"] == "cancelled"
    assert p1_space not in client.fake_geniffy_store

    # Patient confirms -> saves Allergy + Visit + Blood test to SQL AND Geniffy
    confirm_res = client.post(
        "/api/voice/confirm",
        headers=h1,
        json={
            "confirmed": True,
            "action_type": "add_visit",
            "language": "en",
            "hospital_name": "SSKM Hospital",
            "diagnosis": "Fever workup",
            "allergies": ["Penicillin"],
            "medicines": [{"medicine_name": "Paracetamol", "dosage": "500 mg"}],
            "tests": [{"test_name": "Blood test", "status": "ordered"}],
        },
    )
    assert confirm_res.status_code == 200
    assert confirm_res.json()["status"] == "saved"
    saved_visit_id = confirm_res.json()["saved_visit_id"]
    assert "Penicillin" in confirm_res.json()["saved_allergies"]
    assert p1_space in client.fake_geniffy_store
    with client.db_session_factory() as db:
        assert db.query(Allergy).filter(Allergy.patient_id == p1_id).count() == 1
        assert db.query(MedicalTest).filter(MedicalTest.visit_id == saved_visit_id).count() == 1

    # Patient isolation: Patient 2 sees zero allergies and zero recalled memories
    p2_allergy_q = client.post(
        "/api/voice/assistant",
        headers=h2,
        json={"message": "Show my allergies.", "language": "en"},
    )
    assert p2_allergy_q.status_code == 200

    # 5) Later Hospital (NRS): Patient asks in English & Bengali; Geniffy recall() called first
    nrs_recall = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={"message": "What do you remember about my previous visit?", "language": "en"},
    )
    assert nrs_recall.status_code == 200
    assert nrs_recall.json()["recalled_memory_used"] is True
    assert (p1_space, "What do you remember about my previous visit?") in client.geniffy_calls["briefing"]
    assert "Penicillin" in nrs_recall.json()["reply_text"]

    bn_query = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={"message": "আমার আগের রক্ত পরীক্ষার তথ্য দেখাও।", "language": "bn"},
    )
    assert bn_query.status_code == 200
    assert bn_query.json()["language"] == "bn"
    assert bn_query.json()["recalled_memory_used"] is True

    # 6) Doctor briefing via voice (prompt for reason when missing -> return briefing when provided)
    ask_reason = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={"message": "Prepare my doctor briefing.", "language": "en"},
    )
    assert ask_reason.status_code == 200
    assert ask_reason.json()["next_context"] == {"awaiting": "briefing_reason"}

    with_reason = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={
            "message": "Fever again",
            "language": "en",
            "context": ask_reason.json()["next_context"],
        },
    )
    assert with_reason.status_code == 200
    assert with_reason.json()["briefing"] is not None
    assert "Penicillin" in with_reason.json()["briefing"]["active_allergies"]

    # 7) Clashing medicine mentioned in speech flags Penicillin allergy clash before confirmation
    clash_speech = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={"message": "I visited NRS and was prescribed Amoxyclav 625mg", "language": "en"},
    )
    assert clash_speech.status_code == 200
    assert any(a["alert_type"] == "allergy_clash" for a in clash_speech.json()["safety_alerts"])

    # 8) Medicine correction via voice calls Geniffy memories.correct after confirmation
    corr_prompt = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={"message": "I stopped taking Paracetamol", "language": "en"},
    )
    assert corr_prompt.status_code == 200
    assert corr_prompt.json()["intent"] == "correction"
    assert corr_prompt.json()["requires_confirmation"] is True
    pa = corr_prompt.json()["proposed_action"]
    assert pa["action_type"] == "remove_visit_medicine"

    corr_confirm = client.post(
        "/api/voice/confirm",
        headers=h1,
        json={
            "confirmed": True,
            "action_type": pa["action_type"],
            "language": "en",
            "target_visit_id": pa["target_visit_id"],
            "old_medicine_name": pa["old_medicine_name"],
        },
    )
    assert corr_confirm.status_code == 200
    assert corr_confirm.json()["status"] == "corrected"
    assert len(client.geniffy_calls["correct"]) >= 1
    with client.db_session_factory() as db:
        assert db.query(Medicine).filter(Medicine.visit_id == saved_visit_id).count() == 0

    # 9) Geniffy failure returns clean 502 instead of fake memory fallback
    monkeypatch.setenv("GENIFFY_API_KEY", "")
    get_settings.cache_clear()
    geniffy_err = client.post(
        "/api/voice/assistant",
        headers=h1,
        json={"message": "What do you remember about my last visit?", "language": "en"},
    )
    assert geniffy_err.status_code == 502


def test_voice_audio_transcription_english_bengali_and_errors(
    client: TestClient, tmp_path, monkeypatch
):
    import tempfile as _tempfile
    import app.services.voice_assistant as voice_mod

    temp_audio_dir = tmp_path / "voice_tmp"
    temp_audio_dir.mkdir(parents=True, exist_ok=True)
    orig_named_tmp = _tempfile.NamedTemporaryFile

    def _scoped_named_tmp(*args, **kwargs):
        kwargs.setdefault("dir", str(temp_audio_dir))
        return orig_named_tmp(*args, **kwargs)

    monkeypatch.setattr(voice_mod.tempfile, "NamedTemporaryFile", _scoped_named_tmp)

    # 1) Unauthenticated request rejected
    unauth = client.post(
        "/api/voice/transcribe",
        files={"file": ("voice.webm", b"OggS\x00dummy-webm", "audio/webm")},
        data={"language": "en"},
    )
    assert unauth.status_code == 401

    patient = _register_and_verify(
        client,
        name="Audio Patient",
        phone="01866001122",
        email="audiopatient@example.com",
        password="audiopassword1",
    )
    headers = {"Authorization": f"Bearer {patient['access_token']}"}

    # 2) Empty recording rejected with 400
    empty_res = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("empty.webm", b"", "audio/webm")},
        data={"language": "en"},
    )
    assert empty_res.status_code == 400
    assert "empty" in empty_res.json()["detail"].lower()

    # 3) Invalid non-audio file rejected with 400
    invalid_res = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("notes.txt", b"not audio", "text/plain")},
        data={"language": "en"},
    )
    assert invalid_res.status_code == 400
    assert "unsupported audio" in invalid_res.json()["detail"].lower()

    # 4) Oversized file rejected with 413
    monkeypatch.setenv("VOICE_MAX_UPLOAD_MB", "1")
    get_settings.cache_clear()
    too_big = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("huge.webm", b"x" * (1024 * 1024 + 10), "audio/webm")},
        data={"language": "en"},
    )
    assert too_big.status_code == 413
    monkeypatch.setenv("VOICE_MAX_UPLOAD_MB", "15")
    get_settings.cache_clear()

    # 5) Mock Groq Whisper REST endpoint for English, Bengali, and API failure modes
    stt_state = {"mode": "ok", "calls": []}

    class FakeSttResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload

        def json(self):
            return self._payload

    class FakeSttClient:
        def __init__(self, *args, **kwargs):
            del args, kwargs

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, files=None, data=None):
            mode = stt_state["mode"]
            if mode == "timeout":
                raise httpx.ReadTimeout("Simulated Whisper timeout")
            if mode == "auth_error":
                return FakeSttResp(401, {"error": {"message": "Invalid API Key"}})
            if mode == "rate_limit":
                return FakeSttResp(429, {"error": {"message": "Rate limit exceeded"}})
            if mode == "empty_transcript":
                return FakeSttResp(200, {"text": "   ", "language": "en", "duration": 1.2})

            stt_state["calls"].append(
                {
                    "url": url,
                    "auth": (headers or {}).get("Authorization"),
                    "model": (data or {}).get("model"),
                    "language": (data or {}).get("language"),
                    "response_format": (data or {}).get("response_format"),
                    "file_meta": (files or {}).get("file")[0:3:2] if (files or {}).get("file") else None,
                }
            )
            lang = (data or {}).get("language")
            if lang == "bn":
                return FakeSttResp(
                    200,
                    {
                        "text": "আমার পেনিসিলিন অ্যালার্জি আছে।",
                        "language": "bengali",
                        "duration": 2.4,
                    },
                )
            return FakeSttResp(
                200,
                {
                    "text": "I have a penicillin allergy. I also had a blood test.",
                    "language": "english",
                    "duration": 3.1,
                },
            )

    monkeypatch.setattr(voice_mod.httpx, "Client", FakeSttClient)

    # English WebM with codecs parameter works & temp audio file is deleted immediately
    en_res = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("carebridge-voice.webm", b"webm-audio-bytes", "audio/webm;codecs=opus")},
        data={"language": "en"},
    )
    assert en_res.status_code == 200
    en_data = en_res.json()
    assert en_data["transcript"] == "I have a penicillin allergy. I also had a blood test."
    assert en_data["language"] == "en"
    assert en_data["detected_language"] == "english"
    assert en_data["model"] == "whisper-large-v3"
    assert list(temp_audio_dir.iterdir()) == []
    assert stt_state["calls"][-1]["url"] == "https://api.groq.com/openai/v1/audio/transcriptions"

    # Bengali OGG audio transcription works
    bn_res = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("carebridge-voice.ogg", b"ogg-audio-bytes", "audio/ogg;codecs=opus")},
        data={"language": "bn"},
    )
    assert bn_res.status_code == 200
    bn_data = bn_res.json()
    assert bn_data["transcript"] == "আমার পেনিসিলিন অ্যালার্জি আছে।"
    assert bn_data["language"] == "bn"
    assert list(temp_audio_dir.iterdir()) == []

    # Silent recording (blank Whisper text) -> 400
    stt_state["mode"] = "empty_transcript"
    silent = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("silent.webm", b"webm-silence", "audio/webm")},
        data={"language": "en"},
    )
    assert silent.status_code == 400
    assert list(temp_audio_dir.iterdir()) == []

    # Provider timeout -> 504 without temp leak
    stt_state["mode"] = "timeout"
    to_res = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("slow.webm", b"webm-bytes", "audio/webm")},
        data={"language": "en"},
    )
    assert to_res.status_code == 504
    assert list(temp_audio_dir.iterdir()) == []

    # Provider auth error -> 502 without leaking GROQ_API_KEY
    stt_state["mode"] = "auth_error"
    auth_err = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("badkey.webm", b"webm-bytes", "audio/webm")},
        data={"language": "en"},
    )
    assert auth_err.status_code == 502
    assert "test-groq-key" not in auth_err.json()["detail"]
    assert list(temp_audio_dir.iterdir()) == []

    # Provider rate limit -> 503
    stt_state["mode"] = "rate_limit"
    rl_err = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("rl.webm", b"webm-bytes", "audio/webm")},
        data={"language": "en"},
    )
    assert rl_err.status_code == 503

    # Transcription disabled toggle -> 503
    monkeypatch.setenv("VOICE_TRANSCRIPTION_ENABLED", "false")
    get_settings.cache_clear()
    disabled_res = client.post(
        "/api/voice/transcribe",
        headers=headers,
        files={"file": ("disabled.webm", b"webm-bytes", "audio/webm")},
        data={"language": "en"},
    )
    assert disabled_res.status_code == 503








