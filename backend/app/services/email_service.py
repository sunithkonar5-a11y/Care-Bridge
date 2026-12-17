import html
import logging
from typing import Optional

import httpx

from app.config import get_settings


logger = logging.getLogger(__name__)


class EmailDeliveryError(Exception):
    """Raised when Brevo transactional email delivery is unconfigured or fails."""


def _build_otp_html(otp_code: str, action_label: str, expiry_minutes: int) -> str:
    safe_code = html.escape(otp_code)
    safe_action = html.escape(action_label)
    return f"""<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#f4f7fc;font-family:Arial,Helvetica,sans-serif;color:#16243d;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#ffffff;border:1px solid #dce7f7;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#1a56db;padding:20px 24px;color:#ffffff;">
              <h1 style="margin:0;font-size:20px;font-weight:700;">CareBridge</h1>
              <p style="margin:4px 0 0;font-size:12px;opacity:0.9;">Continuity of Care Across Hospitals</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 12px;font-size:14px;line-height:1.5;">
                Use the verification code below to {safe_action}:
              </p>
              <div style="margin:18px 0;padding:14px 18px;background:#eef4ff;border:1px solid #c7dcff;border-radius:12px;text-align:center;">
                <span style="font-size:28px;font-weight:700;letter-spacing:6px;color:#1a56db;">{safe_code}</span>
              </div>
              <p style="margin:0 0 8px;font-size:13px;color:#475569;line-height:1.5;">
                This code expires in <strong>{expiry_minutes} minute(s)</strong> and can only be used once.
              </p>
              <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
                If you did not request this verification code, please ignore this email and review your CareBridge password.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_otp_email(
    to_email: str,
    otp_code: str,
    purpose: str = "login",
    recipient_name: Optional[str] = None,
) -> Optional[str]:
    """
    Send a 6-digit CareBridge OTP email via Brevo's transactional email API
    (POST https://api.brevo.com/v3/smtp/email).
    Returns Brevo's messageId on confirmed acceptance.
    Never logs OTP values or API keys.
    """
    settings = get_settings()
    if not settings.has_brevo_config():
        logger.error("Brevo credentials are not configured in backend/.env.")
        raise EmailDeliveryError(
            "Email verification service is not configured. Please contact support."
        )

    expiry_minutes = max(1, settings.otp_expiry_seconds // 60)
    action_label = (
        "sign in to your CareBridge account"
        if purpose == "login"
        else "verify your Gmail address for CareBridge"
    )

    recipient: dict = {"email": to_email.strip()}
    if recipient_name and recipient_name.strip():
        recipient["name"] = recipient_name.strip()

    payload = {
        "sender": {
            "name": settings.brevo_sender_name.strip() or "CareBridge",
            "email": settings.brevo_sender_email.strip(),
        },
        "to": [recipient],
        "subject": "CareBridge Verification Code",
        "htmlContent": _build_otp_html(otp_code, action_label, expiry_minutes),
        "textContent": (
            f"Your CareBridge verification code to {action_label} is: {otp_code}\n\n"
            f"This code expires in {expiry_minutes} minute(s) and can only be used once.\n"
            f"If you did not request this code, please ignore this email."
        ),
    }
    headers = {
        "api-key": settings.brevo_api_key.strip(),
        "accept": "application/json",
        "content-type": "application/json",
    }

    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(settings.brevo_api_url, json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        logger.warning("Brevo email API request timed out for recipient %s", to_email)
        raise EmailDeliveryError(
            "Verification email delivery timed out. Please try again."
        ) from exc
    except httpx.RequestError as exc:
        logger.warning("Network failure calling Brevo email API for recipient %s", to_email)
        raise EmailDeliveryError(
            "Unable to reach the email verification service. Please try again."
        ) from exc

    if resp.status_code in (200, 201, 202):
        try:
            body = resp.json()
        except ValueError as exc:
            logger.error("Brevo returned non-JSON success response (status=%s)", resp.status_code)
            raise EmailDeliveryError(
                "Email verification service returned an unexpected response."
            ) from exc

        message_id = body.get("messageId") if isinstance(body, dict) else None
        if not message_id:
            logger.error("Brevo response missing messageId (status=%s)", resp.status_code)
            raise EmailDeliveryError(
                "Email verification service did not confirm message acceptance."
            )
        return str(message_id)

    # Parse Brevo error response safely without exposing credentials
    err_detail = ""
    try:
        err_json = resp.json()
        if isinstance(err_json, dict):
            err_detail = str(err_json.get("message") or err_json.get("code") or "")
    except ValueError:
        err_detail = ""

    err_lower = err_detail.lower()
    if resp.status_code in (401, 403):
        logger.error("Brevo authentication/authorization failed (status=%s)", resp.status_code)
        raise EmailDeliveryError(
            "Email verification service authentication failed. Please contact support."
        )
    if resp.status_code == 429:
        logger.warning("Brevo API rate limit reached (status=429)")
        raise EmailDeliveryError(
            "Email verification service is temporarily busy. Please try again shortly."
        )
    if resp.status_code == 400 and (
        "sender" in err_lower
        or "valid" in err_lower
        or "not authorized" in err_lower
        or "unverified" in err_lower
    ):
        logger.error("Brevo rejected sender email (status=400, detail=%s)", err_detail)
        raise EmailDeliveryError(
            "Configured sender email is not verified or authorized in Brevo."
        )

    logger.error("Brevo API error (status=%s, detail=%s)", resp.status_code, err_detail)
    raise EmailDeliveryError(
        "Unable to deliver verification code email right now. Please try again."
    )
