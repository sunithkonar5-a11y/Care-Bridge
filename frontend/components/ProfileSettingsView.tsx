"use client";

import React, { useState } from "react";
import { CheckCircle2, Plus, ShieldCheck, Trash2, User } from "lucide-react";
import { t } from "@/lib/i18n";
import { addPatientAllergy, removePatientAllergy, updateProfile } from "@/services/api";
import { Language, PatientProfile } from "@/types/carebridge";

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
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await updateProfile({
        name,
        phone,
        blood_group: bloodGroup,
        next_follow_up_note: followUpNote,
      });
      await onRefresh();
      setSavedMsg("Profile updated successfully.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddAllergy = async () => {
    if (!newAllergy.trim()) return;
    await addPatientAllergy(newAllergy.trim());
    setNewAllergy("");
    await onRefresh();
  };

  const handleRemoveAllergy = async (id: number) => {
    await removePatientAllergy(id);
    await onRefresh();
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_18px_rgba(16,38,78,0.04)] p-5 sm:p-6">
        <div className="flex items-center gap-3 pb-4 mb-5 border-b border-[#edf2fa]">
          <div className="w-12 h-12 rounded-full bg-[#1e40af] text-white font-bold text-lg flex items-center justify-center">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#16243d]">
              {mode === "settings" ? t(lang, "sideSettings") : t(lang, "navProfile")}
            </h1>
            <p className="text-xs text-[#5a6b84]">
              ID: {patient.patient_code} • {patient.age ? `${patient.age} ${t(lang, "yearsOld")}` : ""}
            </p>
          </div>
        </div>

        {savedMsg && (
          <div className="mb-4 rounded-xl bg-[#eafaf0] border border-[#bbf7d0] px-3.5 py-2.5 text-xs font-semibold text-[#166534] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedMsg}</span>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                Patient Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                Blood Group
              </label>
              <input
                type="text"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1">
                Next Follow-up Note
              </label>
              <input
                type="text"
                value={followUpNote}
                onChange={(e) => setFollowUpNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] text-white text-sm font-semibold cursor-pointer"
          >
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </div>

      {/* Allergies Management */}
      <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_18px_rgba(16,38,78,0.04)] p-5 sm:p-6">
        <h2 className="text-base font-bold text-[#16243d] mb-3">Known Allergies</h2>
        <div className="flex flex-wrap gap-2 mb-4">
          {patient.allergies.length === 0 && (
            <p className="text-xs text-[#5a6b84]">No active allergies recorded.</p>
          )}
          {patient.allergies.map((a) => (
            <span
              key={a.allergy_id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#fde8e8] text-[#991b1b] text-xs font-semibold"
            >
              <span>{a.allergy_name}</span>
              <button
                type="button"
                onClick={() => handleRemoveAllergy(a.allergy_id)}
                className="hover:text-[#dc2626] cursor-pointer"
                aria-label={`Remove ${a.allergy_name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newAllergy}
            onChange={(e) => setNewAllergy(e.target.value)}
            placeholder="Add allergy (e.g. Sulfa)"
            className="flex-1 px-3.5 py-2 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm"
          />
          <button
            type="button"
            onClick={handleAddAllergy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#eef4ff] text-[#1a56db] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>
      </div>

      {/* Language & Privacy Controls */}
      <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_18px_rgba(16,38,78,0.04)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#16a34a] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-[#16243d]">Language & Data Controls</p>
            <p className="text-xs text-[#5a6b84] mt-0.5">
              Interface supports English & Bengali (বাংলা). You control retention and deletion.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="px-3.5 py-2 rounded-xl border border-[#d5e1f2] text-xs font-semibold text-[#16243d] cursor-pointer"
          >
            {lang === "en" ? "Switch to বাংলা" : "Switch to English"}
          </button>
          <button
            type="button"
            onClick={onForgetMe}
            className="px-3.5 py-2 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-xs font-semibold text-[#dc2626] cursor-pointer"
          >
            {t(lang, "forgetMe")}
          </button>
        </div>
      </div>
    </div>
  );
}
