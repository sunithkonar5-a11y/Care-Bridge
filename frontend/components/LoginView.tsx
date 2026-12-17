"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  User,
} from "lucide-react";
import { CareBridgeLogoMark, KolkataHeroIllustration } from "./BrandLogo";
import { t } from "@/lib/i18n";
import {
  RegisterPayload,
  loginWithPassword,
  registerPatient,
  resendLoginOtp,
  startEmailEnrollment,
  verifyLoginOtp,
} from "@/services/api";
import { Language, LoginChallengeResponse } from "@/types/carebridge";

interface LoginViewProps {
  lang: Language;
  demoMode: boolean;
  onToggleLang: () => void;
  onAuthSuccess: () => Promise<void>;
  onGuestLogin: () => Promise<void>;
}

type AuthStep = "login" | "register" | "enroll-email" | "otp";

function formatCountdown(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function LoginView({
  lang,
  demoMode,
  onToggleLang,
  onAuthSuccess,
  onGuestLogin,
}: LoginViewProps) {
  const [step, setStep] = useState<AuthStep>("login");

  // Login / Register fields
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dob, setDob] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  // Two-step OTP / Enrollment state (never stores an access token)
  const [enrollmentToken, setEnrollmentToken] = useState<string | null>(null);
  const [enrollEmail, setEnrollEmail] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [expiresLeft, setExpiresLeft] = useState<number>(0);
  const [resendLeft, setResendLeft] = useState<number>(0);

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Countdown timers for OTP expiration and resend cooldown
  useEffect(() => {
    if (step !== "otp") return;
    if (expiresLeft <= 0 && resendLeft <= 0) return;

    const timer = setInterval(() => {
      setExpiresLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setResendLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, expiresLeft, resendLeft]);

  const enterOtpStep = (challenge: LoginChallengeResponse) => {
    setChallengeId(challenge.challenge_id || null);
    setMaskedEmail(challenge.masked_email || null);
    setExpiresLeft(challenge.expires_in ?? challenge.expires_in_seconds ?? 300);
    setResendLeft(challenge.resend_cooldown_seconds ?? 60);
    setOtpDigits(["", "", "", "", "", ""]);
    setInfoMsg(challenge.message);
    setError(null);
    setStep("otp");
    setTimeout(() => otpInputRefs.current[0]?.focus(), 50);
  };

  const handleLoginOrRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    if (step === "register") {
      if (!name.trim() || !phone.trim() || !email.trim() || password.length < 6) {
        setError("Enter your name, phone, email, and a password (min 6 characters).");
        return;
      }
      if (!consentAccepted) {
        setError(t(lang, "consentRequiredError"));
        return;
      }
      setLoading(true);
      try {
        const payload: RegisterPayload = {
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          password,
          date_of_birth: dob || null,
          blood_group: bloodGroup.trim() || null,
          preferred_language: lang,
          consent_accepted: true,
        };
        const res = await registerPatient(payload);
        enterOtpStep(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Registration failed");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!identifier.trim() || !password) {
      setError("Please enter your email or phone number and password.");
      return;
    }
    setLoading(true);
    try {
      const challenge = await loginWithPassword(identifier.trim(), password);
      if (challenge.status === "email_enrollment_required") {
        setEnrollmentToken(challenge.enrollment_token || null);
        setEnrollEmail("");
        setInfoMsg(challenge.message);
        setError(null);
        setStep("enroll-email");
      } else {
        enterOtpStep(challenge);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleStartEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!enrollmentToken || !enrollEmail.trim()) {
      setError("Please enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const challenge = await startEmailEnrollment(enrollmentToken, enrollEmail.trim());
      setEnrollmentToken(null);
      enterOtpStep(challenge);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpDigitChange = (index: number, rawVal: string) => {
    const digitsOnly = rawVal.replace(/\D/g, "");
    if (!digitsOnly) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    // Handle multi-digit paste or fast typing
    if (digitsOnly.length > 1) {
      const chars = digitsOnly.slice(0, 6).split("");
      setOtpDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i++) {
          next[i] = chars[i] ?? "";
        }
        return next;
      });
      const focusIdx = Math.min(chars.length, 5);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = digitsOnly;
      return next;
    });
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = otpDigits.join("");
    if (expiresLeft <= 0) {
      setError(t(lang, "otpExpiredError"));
      return;
    }
    if (!challengeId || code.length !== 6) {
      setError("Please enter all 6 digits of your verification code.");
      return;
    }
    setLoading(true);
    try {
      await verifyLoginOtp(challengeId, code);
      await onAuthSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
      setOtpDigits(["", "", "", "", "", ""]);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 50);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!challengeId || resendLeft > 0 || resending) return;
    setError(null);
    setInfoMsg(null);
    setResending(true);
    try {
      const challenge = await resendLoginOtp(challengeId);
      enterOtpStep(challenge);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resend verification code.");
    } finally {
      setResending(false);
    }
  };

  const resetToSignIn = () => {
    setStep("login");
    setChallengeId(null);
    setEnrollmentToken(null);
    setMaskedEmail(null);
    setOtpDigits(["", "", "", "", "", ""]);
    setExpiresLeft(0);
    setResendLeft(0);
    setError(null);
    setInfoMsg(null);
  };

  const handleGuest = async () => {
    setError(null);
    setLoading(true);
    try {
      await onGuestLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Guest sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const otpCode = otpDigits.join("");
  const otpExpired = step === "otp" && expiresLeft <= 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#edf3ff] via-[#e2edff] to-[#d9e7ff] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[420px] bg-white rounded-[28px] shadow-[0_20px_50px_rgba(26,86,219,0.12)] border border-[#dce7f7] overflow-hidden">
        {/* Top scenic brand header */}
        <div className="relative bg-gradient-to-b from-[#f3f8ff] to-[#dfecff] pt-6 text-center">
          <button
            type="button"
            onClick={onToggleLang}
            className="absolute top-4 right-4 px-2.5 py-1 rounded-full bg-white/90 border border-[#d6e3f7] text-xs font-semibold text-[#16243d] hover:bg-white transition cursor-pointer"
          >
            {lang === "en" ? "বাংলা | EN" : "EN | বাংলা"}
          </button>

          <div className="flex flex-col items-center px-6">
            <CareBridgeLogoMark className="w-14 h-14 mb-1.5" />
            <h1 className="text-[28px] font-bold tracking-tight text-[#1a56db] leading-tight">
              CareBridge
            </h1>
            <p className="text-sm font-medium text-[#2c436e] mt-0.5">
              {t(lang, "brandSubtitle")}
            </p>
          </div>

          <div className="mt-2">
            <KolkataHeroIllustration />
          </div>
        </div>

        {/* White Card */}
        <div className="bg-white rounded-t-[26px] -mt-5 relative z-10 px-6 pt-6 pb-6">
          <div className="text-center mb-4">
            <h2 className="text-[22px] font-bold text-[#16243d]">
              {step === "register"
                ? t(lang, "createAccount")
                : step === "otp"
                  ? t(lang, "otpStepTitle")
                  : step === "enroll-email"
                    ? t(lang, "enrollEmailTitle")
                    : t(lang, "welcomeBack")}
            </h2>
            <p className="text-xs sm:text-sm text-[#5a6b84] mt-1">
              {step === "register"
                ? t(lang, "registerSub")
                : step === "otp"
                  ? `${t(lang, "otpStepSub")} ${maskedEmail || ""}`
                  : step === "enroll-email"
                    ? t(lang, "enrollEmailSub")
                    : t(lang, "signInSub")}
            </p>
          </div>

          {infoMsg && !error && (
            <div className="mb-4 rounded-xl bg-[#eef4ff] border border-[#c7dcff] px-3.5 py-2.5 text-xs font-medium text-[#1e3a6e]">
              {infoMsg}
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-[#fef0f0] border border-[#fecaca] px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]">
              {error}
            </div>
          )}

          {/* STEP 1A: Login / Register */}
          {(step === "login" || step === "register") && (
            <>
              <form onSubmit={handleLoginOrRegisterSubmit} className="space-y-3">
                {step === "register" ? (
                  <>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#1a56db] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t(lang, "fullNamePlaceholder")}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#7f90a8] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
                      />
                    </div>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#1a56db] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={t(lang, "phonePlaceholder")}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#7f90a8] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
                      />
                    </div>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#1a56db] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t(lang, "emailPlaceholder")}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#7f90a8] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
                      />
                    </div>
                  </>
                ) : (
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#1a56db] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={t(lang, "emailOrPhonePlaceholder")}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#7f90a8] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
                    />
                  </div>
                )}

                <div className="relative">
                  <Lock className="w-4 h-4 text-[#1a56db] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t(lang, "passwordPlaceholder")}
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#7f90a8] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#7f90a8] hover:text-[#16243d] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {step === "register" && (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#5a6b84] mb-1">
                          {t(lang, "dobLabel")}
                        </label>
                        <input
                          type="date"
                          value={dob}
                          onChange={(e) => setDob(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-xs text-[#16243d]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#5a6b84] mb-1">
                          Blood Group
                        </label>
                        <input
                          type="text"
                          value={bloodGroup}
                          onChange={(e) => setBloodGroup(e.target.value)}
                          placeholder={t(lang, "bloodGroupPlaceholder")}
                          className="w-full px-3 py-2 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-xs text-[#16243d]"
                        />
                      </div>
                    </div>

                    <label className="flex items-start gap-2.5 rounded-xl bg-[#f4f8ff] border border-[#d5e1f2] p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentAccepted}
                        onChange={(e) => setConsentAccepted(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#1a56db]"
                      />
                      <span className="text-[11px] text-[#2c436e] leading-snug">
                        {t(lang, "consentLabel")}
                      </span>
                    </label>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {step === "register" ? t(lang, "registerButton") : t(lang, "signIn")}
                  </span>
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInfoMsg(null);
                  setStep((s) => (s === "login" ? "register" : "login"));
                }}
                className="w-full mt-3 text-xs font-semibold text-[#1a56db] hover:underline cursor-pointer"
              >
                {step === "register" ? t(lang, "alreadyRegistered") : t(lang, "needAccount")}
              </button>

              {demoMode && (
                <>
                  <div className="flex items-center gap-3 my-3">
                    <div className="h-px flex-1 bg-[#e5edf7]" />
                    <span className="text-xs font-medium text-[#7f90a8]">{t(lang, "or")}</span>
                    <div className="h-px flex-1 bg-[#e5edf7]" />
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGuest}
                    className="w-full py-2.5 rounded-xl border border-[#cfdcf0] bg-white hover:bg-[#f4f8ff] text-[#16243d] font-semibold text-sm transition cursor-pointer"
                  >
                    {t(lang, "continueGuest")}
                  </button>
                </>
              )}
            </>
          )}

          {/* STEP 1B: Safe Email Enrollment for Existing Patients Without Verified Email */}
          {step === "enroll-email" && (
            <form onSubmit={handleStartEnrollment} className="space-y-3.5">
              <div className="relative">
                <Mail className="w-4 h-4 text-[#1a56db] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={enrollEmail}
                  onChange={(e) => setEnrollEmail(e.target.value)}
                  placeholder={t(lang, "emailPlaceholder")}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#7f90a8] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t(lang, "sendVerificationCode")}</span>
              </button>

              <button
                type="button"
                onClick={resetToSignIn}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#5a6b84] hover:text-[#16243d] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t(lang, "backToSignIn")}</span>
              </button>
            </form>
          )}

          {/* STEP 2: Six-Digit Gmail OTP Verification */}
          {step === "otp" && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-center gap-2">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? "one-time-code" : "off"}
                    maxLength={6}
                    value={digit}
                    disabled={loading}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`OTP digit ${idx + 1}`}
                    className="w-11 h-12 text-center text-lg font-bold rounded-xl border border-[#cfdcf0] bg-[#fafcff] text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/30 focus:border-[#1a56db]"
                  />
                ))}
              </div>

              <div className="flex items-center justify-between text-xs px-1">
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    otpExpired ? "text-[#dc2626]" : "text-[#5a6b84]"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {otpExpired
                    ? t(lang, "otpExpiredError")
                    : `${t(lang, "expiresIn")} ${formatCountdown(expiresLeft)}`}
                </span>
              </div>

              <button
                type="submit"
                disabled={loading || otpExpired || otpCode.length !== 6}
                className="w-full py-3 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] disabled:opacity-55 text-white font-semibold text-sm shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>{t(lang, "verifyOtpButton")}</span>
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={resetToSignIn}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#5a6b84] hover:text-[#16243d] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t(lang, "backToSignIn")}</span>
                </button>

                <button
                  type="button"
                  disabled={resendLeft > 0 || resending}
                  onClick={handleResendOtp}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a56db] disabled:text-[#94a3b8] hover:underline cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`} />
                  <span>
                    {resendLeft > 0
                      ? `${t(lang, "resendInSeconds")} ${resendLeft}s`
                      : t(lang, "resendOtpButton")}
                  </span>
                </button>
              </div>
            </form>
          )}

          <div className="mt-4 text-center space-y-1">
            <p className="text-xs font-medium text-[#5a6b84]">
              {t(lang, "secureFooter")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
