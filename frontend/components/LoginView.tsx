"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  FileScan,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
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
    <div className="min-h-screen bg-canvas flex flex-col justify-center p-3 sm:p-6 lg:p-10">
      <div className="w-full max-w-5xl mx-auto bg-surface rounded-panel shadow-elevated border border-border overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Editorial Clinical Panel (One Medical warmth + Linear precision) */}
        <div className="hidden lg:flex lg:col-span-6 bg-ink text-white p-8 flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-control bg-white/10 border border-white/15 flex items-center justify-center">
                  <CareBridgeLogoMark className="w-7 h-7" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-white leading-none">
                    CareBridge
                  </h1>
                  <p className="text-[11px] font-medium text-clinical-teal-border mt-1">
                    Continuity of Care Record
                  </p>
                </div>
              </div>
              <span className="cb-data cb-badge px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-zinc-200">
                EN · বাংলা
              </span>
            </div>

            <div className="space-y-2.5 pt-2">
              <p className="text-2xl font-bold tracking-tight text-white leading-snug">
                {t(lang, "brandSubtitle")}
              </p>
              <p className="text-sm text-zinc-300 leading-relaxed max-w-md">
                Carry one verified medical timeline across hospitals and clinics—built for a 30-second doctor briefing and zero missed allergies.
              </p>
            </div>

            {/* Cleanly Framed Kolkata Continuity Illustration */}
            <div className="rounded-card border border-white/15 bg-[#EAF3FA] overflow-hidden">
              <KolkataHeroIllustration />
            </div>

            {/* Editorial Capability List (hairline rows, zero nested card clutter) */}
            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              <div className="py-3 flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-clinical-teal-border shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">30-Second Doctor Briefing</p>
                  <p className="text-[11px] text-zinc-300">
                    Under-100-word clinical snapshot with print and .txt export
                  </p>
                </div>
              </div>
              <div className="py-3 flex items-start gap-3">
                <FileScan className="w-4 h-4 text-clinical-teal-border shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Side-by-Side OCR Verification</p>
                  <p className="text-[11px] text-zinc-300">
                    Review PaddleOCR and Groq extractions alongside your prescription
                  </p>
                </div>
              </div>
              <div className="py-3 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Allergy Clash &amp; Repeat-Test Guard</p>
                  <p className="text-[11px] text-zinc-300">
                    Real-time drug-allergy checks across every hospital visit
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-5 flex items-center justify-between text-xs text-zinc-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              {t(lang, "secureFooter")}
            </span>
            <span className="cb-data text-[11px] text-zinc-400">Patient-Controlled Vault</span>
          </div>
        </div>

        {/* Right Authentication Sheet */}
        <div className="lg:col-span-6 flex flex-col justify-between p-4 sm:p-8 lg:p-10 bg-surface">
          <div>
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3 pb-5 border-b border-border lg:border-b-0 lg:pb-3">
              <div className="flex lg:hidden items-center gap-2.5 min-w-0">
                <CareBridgeLogoMark className="w-8 h-8 shrink-0" />
                <div className="min-w-0">
                  <h1 className="text-lg font-bold tracking-tight text-ink leading-none">
                    CareBridge
                  </h1>
                  <p className="text-[11px] font-medium text-ink-muted leading-snug mt-0.5">
                    {t(lang, "brandSubtitle")}
                  </p>
                </div>
              </div>

              <div className="hidden lg:flex items-center gap-2 text-xs font-medium text-ink-muted">
                <ShieldCheck className="w-4 h-4 text-verified-accent" />
                <span>{t(lang, "dataSecureBadge")}</span>
              </div>

              <button
                type="button"
                onClick={onToggleLang}
                aria-label={
                  lang === "en" ? "Switch language to Bengali" : "Switch language to English"
                }
                className="cb-interactive h-8 p-0.5 rounded-full border border-border-strong bg-surface-subtle inline-flex items-center text-[11px] font-bold cursor-pointer shrink-0"
              >
                <span
                  className={`px-2.5 py-0.5 rounded-full transition-colors ${
                    lang === "en" ? "bg-surface text-clinical-blue shadow-xs" : "text-ink-muted"
                  }`}
                >
                  EN
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full transition-colors ${
                    lang === "bn" ? "bg-surface text-clinical-blue shadow-xs" : "text-ink-muted"
                  }`}
                >
                  বাংলা
                </span>
              </button>
            </div>

            {/* Mode Tabs */}
            {(step === "login" || step === "register") && (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="mt-4 p-1 rounded-control bg-surface-subtle border border-border grid grid-cols-2 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={step === "login"}
                  onClick={() => {
                    setError(null);
                    setInfoMsg(null);
                    setStep("login");
                  }}
                  className={`cb-interactive min-h-[38px] rounded-badge text-xs sm:text-sm font-semibold cursor-pointer ${
                    step === "login"
                      ? "bg-surface text-ink shadow-xs border border-border"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {t(lang, "signIn")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={step === "register"}
                  onClick={() => {
                    setError(null);
                    setInfoMsg(null);
                    setStep("register");
                  }}
                  className={`cb-interactive min-h-[38px] rounded-badge text-xs sm:text-sm font-semibold cursor-pointer ${
                    step === "register"
                      ? "bg-surface text-ink shadow-xs border border-border"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {t(lang, "createAccount")}
                </button>
              </div>
            )}

            <div className="mt-5 mb-5">
              <h2 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
                {step === "register"
                  ? t(lang, "createAccount")
                  : step === "otp"
                    ? t(lang, "otpStepTitle")
                    : step === "enroll-email"
                      ? t(lang, "enrollEmailTitle")
                      : t(lang, "welcomeBack")}
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted mt-1">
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
              <div className="mb-4 cb-status-info cb-alert-enter px-3.5 py-2.5 text-xs font-medium">
                {infoMsg}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-4 cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent px-3.5 py-2.5 text-xs font-medium"
              >
                {error}
              </div>
            )}

            {(step === "login" || step === "register") && (
              <>
                <form onSubmit={handleLoginOrRegisterSubmit} className="space-y-3.5">
                  {step === "register" ? (
                    <>
                      <div>
                        <label htmlFor="auth-name" className="block cb-label mb-1">
                          {t(lang, "fullNamePlaceholder")}
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={t(lang, "fullNamePlaceholder")}
                            className="cb-input pl-10 pr-4 py-2.5"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="auth-phone" className="block cb-label mb-1">
                            {t(lang, "phonePlaceholder")}
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-phone"
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder={t(lang, "phonePlaceholder")}
                              className="cb-input cb-data pl-10 pr-4 py-2.5"
                            />
                          </div>
                        </div>
                        <div>
                          <label htmlFor="auth-email" className="block cb-label mb-1">
                            {t(lang, "emailPlaceholder")}
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-email"
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder={t(lang, "emailPlaceholder")}
                              className="cb-input pl-10 pr-4 py-2.5"
                            />
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <label htmlFor="auth-identifier" className="block cb-label mb-1.5">
                        {t(lang, "emailOrPhonePlaceholder")}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-identifier"
                          type="text"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder={t(lang, "emailOrPhonePlaceholder")}
                          className="cb-input pl-10 pr-4 py-2.5"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-password" className="block cb-label mb-1.5">
                      {t(lang, "passwordPlaceholder")}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t(lang, "passwordPlaceholder")}
                        className="cb-input pl-10 pr-11 py-2.5"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="Toggle password visibility"
                        className="cb-interactive absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer rounded-sm"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {step === "register" && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <label htmlFor="register-dob" className="block cb-label mb-1">
                            {t(lang, "dobLabel")}
                          </label>
                          <input
                            id="register-dob"
                            type="date"
                            value={dob}
                            onChange={(e) => setDob(e.target.value)}
                            className="cb-input cb-data px-3 py-2"
                          />
                        </div>
                        <div className="min-w-0">
                          <label htmlFor="register-blood-group" className="block cb-label mb-1">
                            Blood Group
                          </label>
                          <input
                            id="register-blood-group"
                            type="text"
                            value={bloodGroup}
                            onChange={(e) => setBloodGroup(e.target.value)}
                            placeholder={t(lang, "bloodGroupPlaceholder")}
                            className="cb-input px-3 py-2"
                          />
                        </div>
                      </div>

                      <label className="flex items-start gap-2.5 rounded-control bg-clinical-blue-soft/65 border border-clinical-blue-border p-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={consentAccepted}
                          onChange={(e) => setConsentAccepted(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-clinical-blue shrink-0 rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinical-blue"
                        />
                        <span className="text-[11px] text-ink-secondary leading-snug">
                          {t(lang, "consentLabel")}
                        </span>
                      </label>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="cb-btn-primary w-full min-h-[44px] py-3 text-sm shadow-xs"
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
                  className="cb-interactive w-full mt-3 text-xs font-semibold text-clinical-blue hover:underline cursor-pointer rounded-sm py-1.5"
                >
                  {step === "register" ? t(lang, "alreadyRegistered") : t(lang, "needAccount")}
                </button>

                {demoMode && (
                  <>
                    <div className="flex items-center gap-3 my-3">
                      <div className="h-px flex-1 bg-border" />
                      <span className="text-xs font-medium text-ink-muted">{t(lang, "or")}</span>
                      <div className="h-px flex-1 bg-border" />
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleGuest}
                      className="cb-btn-secondary w-full min-h-[44px] py-2.5 text-sm"
                    >
                      {t(lang, "continueGuest")}
                    </button>
                  </>
                )}
              </>
            )}

            {step === "enroll-email" && (
              <form onSubmit={handleStartEnrollment} className="space-y-3.5">
                <div>
                  <label htmlFor="enroll-email" className="block cb-label mb-1.5">
                    {t(lang, "emailPlaceholder")}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="enroll-email"
                      type="email"
                      value={enrollEmail}
                      onChange={(e) => setEnrollEmail(e.target.value)}
                      placeholder={t(lang, "emailPlaceholder")}
                      className="cb-input pl-10 pr-4 py-2.5"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="cb-btn-primary w-full min-h-[44px] py-3 text-sm shadow-xs"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{t(lang, "sendVerificationCode")}</span>
                </button>

                <button
                  type="button"
                  onClick={resetToSignIn}
                  className="cb-interactive w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer rounded-sm"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t(lang, "backToSignIn")}</span>
                </button>
              </form>
            )}

            {step === "otp" && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="flex items-center justify-center gap-1.5 sm:gap-2">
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
                      className="cb-input cb-data w-10 sm:w-11 h-12 text-center text-lg font-bold px-0"
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs px-1">
                  <span
                    className={`cb-data inline-flex items-center gap-1 font-medium ${
                      otpExpired ? "text-allergy-text font-semibold" : "text-ink-muted"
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
                  className="cb-btn-primary w-full min-h-[44px] py-3 text-sm shadow-xs"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>{t(lang, "verifyOtpButton")}</span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={resetToSignIn}
                    className="cb-interactive inline-flex items-center gap-1 min-h-[40px] text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer rounded-sm"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t(lang, "backToSignIn")}</span>
                  </button>

                  <button
                    type="button"
                    disabled={resendLeft > 0 || resending}
                    onClick={handleResendOtp}
                    className="cb-interactive cb-data inline-flex items-center gap-1.5 min-h-[40px] text-xs font-semibold text-clinical-blue disabled:text-ink-secondary hover:underline cursor-pointer disabled:cursor-not-allowed rounded-sm"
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
          </div>

          <div className="mt-6 pt-4 border-t border-border text-center lg:text-left">
            <p className="cb-caption font-medium">{t(lang, "secureFooter")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
