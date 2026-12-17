"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock, Phone, User } from "lucide-react";
import { CareBridgeLogoMark, KolkataHeroIllustration } from "./BrandLogo";
import { t } from "@/lib/i18n";
import { RegisterPayload } from "@/services/api";
import { Language } from "@/types/carebridge";

interface LoginViewProps {
  lang: Language;
  demoMode: boolean;
  onToggleLang: () => void;
  onLogin: (phone: string, password: string) => Promise<void>;
  onRegister: (payload: RegisterPayload) => Promise<void>;
  onGuestLogin: () => Promise<void>;
}

export function LoginView({
  lang,
  demoMode,
  onToggleLang,
  onLogin,
  onRegister,
  onGuestLogin,
}: LoginViewProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [dob, setDob] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "register") {
      if (!name.trim() || !phone.trim() || password.length < 6) {
        setError("Enter your name, phone number, and a password (min 6 characters).");
        return;
      }
      if (!consentAccepted) {
        setError(t(lang, "consentRequiredError"));
        return;
      }
      setLoading(true);
      try {
        await onRegister({
          name: name.trim(),
          phone: phone.trim(),
          password,
          date_of_birth: dob || null,
          blood_group: bloodGroup.trim() || null,
          preferred_language: lang,
          consent_accepted: true,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Registration failed");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!phone.trim() || !password) {
      setError("Please enter your phone number and password.");
      return;
    }
    setLoading(true);
    try {
      await onLogin(phone, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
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
              {mode === "register" ? t(lang, "createAccount") : t(lang, "welcomeBack")}
            </h2>
            <p className="text-xs sm:text-sm text-[#5a6b84] mt-1">
              {mode === "register" ? t(lang, "registerSub") : t(lang, "signInSub")}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-[#fef0f0] border border-[#fecaca] px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "register" && (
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
            )}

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

            {mode === "register" && (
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
              className="w-full py-3 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition cursor-pointer"
            >
              {loading
                ? "..."
                : mode === "register"
                  ? t(lang, "registerButton")
                  : t(lang, "signIn")}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode((m) => (m === "login" ? "register" : "login"));
            }}
            className="w-full mt-3 text-xs font-semibold text-[#1a56db] hover:underline cursor-pointer"
          >
            {mode === "register" ? t(lang, "alreadyRegistered") : t(lang, "needAccount")}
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

          <div className="mt-4 text-center space-y-1">
            <p className="text-xs font-medium text-[#5a6b84]">
              {t(lang, "secureFooter")}
            </p>
            {demoMode && (
              <p className="text-[11px] text-[#8394ab]">
                Demo: <code className="font-semibold text-[#1a56db]">01711000001</code> /{" "}
                <code className="font-semibold text-[#1a56db]">carebridge</code>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
