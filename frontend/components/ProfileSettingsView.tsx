"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Globe, Plus, Settings, ShieldAlert, ShieldCheck, Trash2, User } from "lucide-react";
import { ConfirmModal } from "./ConfirmModal";
import { t } from "@/lib/i18n";
import { addPatientAllergy, removePatientAllergy, updateProfile } from "@/services/api";
import { Language, PatientProfile } from "@/types/carebridge";

function formatConsentDate(dateStr?: string | null): string {
  if (!dateStr) return "";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

interface ProfileSettingsViewProps {
  lang: Language;
  mode: "profile" | "settings";
  patient: PatientProfile;
  onToggleLang: () => void;
  onRefresh: () => Promise<void>;
  onForgetMe: () => void;
}

export function ProfileSettingsView({
  lang,
  mode,
  patient,
  onToggleLang,
  onRefresh,
  onForgetMe,
}: ProfileSettingsViewProps) {
  const [name, setName] = useState(patient.name);
  const [phone, setPhone] = useState(patient.phone);
  const [bloodGroup, setBloodGroup] = useState(patient.blood_group || "B+");
  const [followUpNote, setFollowUpNote] = useState(patient.next_follow_up_note || "in 1 month");
  const [newAllergy, setNewAllergy] = useState("");
  const [consentGiven, setConsentGiven] = useState(Boolean(patient.consent_given));
  const [consentConfirmOpen, setConsentConfirmOpen] = useState(false);
  const [consentSaving, setConsentSaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setConsentGiven(Boolean(patient.consent_given));
  }, [patient.consent_given]);

  useEffect(() => {
    setSavedMsg(null);
    setErrorMsg(null);
  }, [mode]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await updateProfile({
        name,
        phone,
        blood_group: bloodGroup,
        next_follow_up_note: followUpNote,
      });
      await onRefresh();
      setSavedMsg("Profile updated successfully.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddAllergy = async () => {
    if (!newAllergy.trim()) return;
    setErrorMsg(null);
    try {
      await addPatientAllergy(newAllergy.trim());
      setNewAllergy("");
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to add allergy.");
    }
  };

  const handleRemoveAllergy = async (id: number) => {
    setErrorMsg(null);
    try {
      await removePatientAllergy(id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to remove allergy.");
    }
  };

  const applyConsentChange = async (nextValue: boolean) => {
    setConsentSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    setConsentGiven(nextValue);

    try {
      await updateProfile({ consent_given: nextValue });
      await onRefresh();
      setSavedMsg(nextValue ? t(lang, "consentEnabledMsg") : t(lang, "consentDisabledMsg"));
      setConsentConfirmOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(lang, "consentErrorMsg"));
      try {
        await onRefresh();
      } catch {
        // ignore secondary refresh failure
      }
      setConsentGiven(Boolean(patient.consent_given));
    } finally {
      setConsentSaving(false);
    }
  };

  const handleToggleConsent = () => {
    if (consentSaving) return;
    const nextValue = !consentGiven;

    if (!nextValue) {
      setConsentConfirmOpen(true);
      return;
    }

    void applyConsentChange(true);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {mode === "profile" ? (
        <>
          <div className="cb-card p-4 sm:p-6">
            <div className="flex items-center gap-3 pb-4 mb-5 border-b border-border">
              <div className="w-12 h-12 rounded-full bg-clinical-blue text-white font-bold text-lg flex items-center justify-center shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="cb-title-page">{t(lang, "navProfile")}</h1>
                <p className="cb-data cb-caption">
                  ID: {patient.patient_code}
                  {patient.age ? ` · ${patient.age} ${t(lang, "yearsOld")}` : ""}
                </p>
              </div>
            </div>

            {savedMsg && (
              <div
                role="status"
                className="mb-4 cb-status-verified cb-alert-enter px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-verified-accent shrink-0" />
                <span>{savedMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div
                role="alert"
                className="mb-4 cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent px-3.5 py-2.5 text-xs font-semibold"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="profile-name" className="block cb-label mb-1">
                    Patient Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="cb-input px-3.5 py-2.5"
                  />
                </div>
                <div>
                  <label htmlFor="profile-phone" className="block cb-label mb-1">
                    Phone Number
                  </label>
                  <input
                    id="profile-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="cb-input cb-data px-3.5 py-2.5"
                  />
                </div>
                <div>
                  <label htmlFor="profile-blood-group" className="block cb-label mb-1">
                    Blood Group
                  </label>
                  <input
                    id="profile-blood-group"
                    type="text"
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="cb-input px-3.5 py-2.5"
                  />
                </div>
                <div>
                  <label htmlFor="profile-followup" className="block cb-label mb-1">
                    Next Follow-up Note
                  </label>
                  <input
                    id="profile-followup"
                    type="text"
                    value={followUpNote}
                    onChange={(e) => setFollowUpNote(e.target.value)}
                    className="cb-input px-3.5 py-2.5"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="cb-btn-primary min-h-[44px] sm:min-h-[40px] w-full sm:w-auto px-5 py-2.5 text-sm shadow-xs"
              >
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </form>
          </div>

          {/* Allergies Management */}
          <div className="cb-card p-4 sm:p-6">
            <h2 className="cb-title-card mb-3">Known Allergies</h2>
            <div className="flex flex-wrap gap-2 mb-4">
              {patient.allergies.length === 0 && (
                <p className="cb-caption">No active allergies recorded.</p>
              )}
              {patient.allergies.map((a) => (
                <span
                  key={a.allergy_id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-badge bg-allergy-pill border border-allergy-border text-allergy-text text-xs font-semibold"
                >
                  <span>{a.allergy_name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveAllergy(a.allergy_id)}
                    className="cb-interactive min-w-[28px] min-h-[28px] -mr-1 inline-flex items-center justify-center text-allergy-text hover:text-allergy-strong cursor-pointer rounded-sm"
                    aria-label={`Remove ${a.allergy_name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newAllergy}
                onChange={(e) => setNewAllergy(e.target.value)}
                aria-label="Add allergy"
                placeholder="Add allergy (e.g. Sulfa)"
                className="cb-input flex-1 min-w-0 px-3.5 py-2"
              />
              <button
                type="button"
                onClick={handleAddAllergy}
                className="cb-btn-soft min-h-[44px] sm:min-h-[40px] px-4 py-2 text-xs shrink-0"
              >
                <Plus className="w-4 h-4" /> Add Allergy
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Settings Header + Language & Memory Controls */}
          <div className="cb-card overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-border flex items-center gap-3">
              <div className="w-11 h-11 rounded-control bg-clinical-blue-soft border border-clinical-blue-border text-clinical-blue flex items-center justify-center shrink-0">
                <Settings className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="cb-title-page">{t(lang, "sideSettings")}</h1>
                <p className="text-sm text-ink-muted mt-0.5">
                  {lang === "bn"
                    ? "ভাষা, স্মার্ট হেলথ মেমোরি এবং অ্যাকাউন্টের গোপনীয়তা নিয়ন্ত্রণ করুন।"
                    : "Manage your interface language, smart health memory, and account privacy."}
                </p>
              </div>
            </div>

            {(savedMsg || errorMsg) && (
              <div className="px-4 sm:px-6 pt-4">
                {savedMsg && (
                  <div
                    role="status"
                    className="cb-status-verified cb-alert-enter px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-verified-accent shrink-0" />
                    <span>{savedMsg}</span>
                  </div>
                )}
                {errorMsg && (
                  <div
                    role="alert"
                    className="cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent px-3.5 py-2.5 text-xs font-semibold"
                  >
                    {errorMsg}
                  </div>
                )}
              </div>
            )}

            <div className="divide-y divide-border">
              {/* Language Switcher Row */}
              <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <Globe className="w-5 h-5 text-clinical-teal shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">
                      {lang === "bn" ? "ইন্টারফেসের ভাষা" : "Interface Language"}
                    </p>
                    <p className="cb-caption mt-0.5">
                      {lang === "bn"
                        ? "CareBridge ইংরেজি এবং বাংলা উভয় ভাষায় ব্যবহার করা যায়।"
                        : "CareBridge supports both English and Bengali (বাংলা)."}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleLang}
                  aria-label={
                    lang === "en" ? "Switch language to Bengali" : "Switch language to English"
                  }
                  className="cb-interactive self-start sm:self-auto h-10 sm:h-9 p-1 rounded-full border border-border-strong bg-surface-subtle inline-flex items-center text-xs font-bold cursor-pointer shrink-0"
                >
                  <span
                    className={`px-3 py-1 rounded-full transition-colors ${
                      lang === "en"
                        ? "bg-surface text-clinical-blue shadow-xs"
                        : "text-ink-muted"
                    }`}
                  >
                    EN
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full transition-colors ${
                      lang === "bn"
                        ? "bg-surface text-clinical-blue shadow-xs"
                        : "text-ink-muted"
                    }`}
                  >
                    বাংলা
                  </span>
                </button>
              </div>

              {/* Medical History Memory Switch Row */}
              <div className="p-4 sm:p-6 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <ShieldCheck className="w-5 h-5 text-verified-accent shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-bold text-ink">
                      {t(lang, "consentMemorySwitchLabel")}
                    </p>
                    <p className="cb-caption">
                      {lang === "bn"
                        ? "ডক্টর ব্রিফিংয়ের জন্য নিশ্চিতকৃত ভিজিট ও অ্যালার্জির সারসংক্ষেপ মনে রাখে।"
                        : "Keeps confirmed visit context ready for 30-second doctor briefings."}
                    </p>
                    {patient.consent_at && (
                      <p className="cb-data cb-caption">
                        Last updated: {formatConsentDate(patient.consent_at)}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={consentGiven}
                  aria-label={t(lang, "consentMemorySwitchLabel")}
                  disabled={consentSaving}
                  onClick={handleToggleConsent}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinical-blue ${
                    consentGiven ? "bg-clinical-blue" : "bg-border-strong"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      consentGiven ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Danger Zone: Forget Me */}
          <div className="cb-card border-allergy-border/80 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <ShieldAlert className="w-5 h-5 text-allergy-accent shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-allergy-strong">
                  {lang === "bn" ? "অ্যাকাউন্ট ও ডেটা মুছে ফেলুন" : "Data & Privacy Danger Zone"}
                </h2>
                <p className="cb-caption mt-0.5">
                  {lang === "bn"
                    ? "আপনার CareBridge অ্যাকাউন্ট, ভিজিট ইতিহাস, অ্যালার্জি, প্রেসক্রিপশন এবং স্মার্ট হেলথ মেমোরি স্থায়ীভাবে মুছে ফেলুন।"
                    : "Permanently delete your CareBridge account, visit timeline, allergies, prescriptions, and smart health memory."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onForgetMe}
              className="cb-interactive inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-control bg-allergy-bg border border-allergy-border hover:bg-allergy-pill text-xs font-semibold text-allergy-text cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t(lang, "forgetMe")}</span>
            </button>
          </div>
        </>
      )}

      <ConfirmModal
        open={consentConfirmOpen}
        title={
          lang === "bn"
            ? "স্মার্ট হেলথ মেমোরি বন্ধ করবেন?"
            : "Turn off smart health memory?"
        }
        description={t(lang, "consentTurnOffConfirm")}
        confirmLabel={lang === "bn" ? "বন্ধ করুন" : "Turn Off Memory"}
        cancelLabel={lang === "bn" ? "চালু রাখুন" : "Keep Memory On"}
        tone="caution"
        loading={consentSaving}
        onConfirm={() => applyConsentChange(false)}
        onCancel={() => setConsentConfirmOpen(false)}
      />
    </div>
  );
}
