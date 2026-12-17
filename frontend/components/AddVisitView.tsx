"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";
import { t } from "@/lib/i18n";
import {
  checkSafety,
  createVisit,
  uploadAndProcessPrescription,
} from "@/services/api";
import {
  Language,
  PrescriptionDocument,
  SafetyAlert,
  SelectedHospitalState,
} from "@/types/carebridge";

interface AddVisitViewProps {
  lang: Language;
  selectedHospital?: SelectedHospitalState | null;
  onClearSelectedHospital?: () => void;
  onOpenHospitalDiscovery?: () => void;
  onBack: () => void;
  onVisitSaved: () => Promise<void>;
  onPrescriptionReadyForVerify: (doc: PrescriptionDocument) => void;
}

const HOSPITALS = [
  "SSKM Hospital",
  "NRS Medical College",
  "Medical College Kolkata",
  "Private Hospital",
  "Apollo Multispeciality Hospital",
  "AMRI Hospital",
];

export function AddVisitView({
  lang,
  selectedHospital,
  onClearSelectedHospital,
  onOpenHospitalDiscovery,
  onBack,
  onVisitSaved,
  onPrescriptionReadyForVerify,
}: AddVisitViewProps) {
  const [hospital, setHospital] = useState("SSKM Hospital");
  const [customHospital, setCustomHospital] = useState("");
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [diagnosis, setDiagnosis] = useState("");
  const [medicinesInput, setMedicinesInput] = useState("");
  const [testsInput, setTestsInput] = useState("");
  const [allergiesInput, setAllergiesInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveAlerts, setLiveAlerts] = useState<SafetyAlert[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Run live safety check as patient types medicines or tests
  useEffect(() => {
    const meds = medicinesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const tests = testsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (meds.length === 0 && tests.length === 0) {
      setLiveAlerts([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await checkSafety(meds, tests);
        setLiveAlerts(res.alerts);
      } catch {
        // non-blocking
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [medicinesInput, testsInput]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const rawHospital = selectedHospital
      ? selectedHospital.hospital_name || selectedHospital.name
      : hospital === "__other__"
        ? customHospital
        : hospital;
    const finalHospital = rawHospital.replace(/\s+/g, " ").trim();
    if (!finalHospital || !visitDate) {
      setError("Please select or enter a valid hospital name and visit date.");
      return;
    }

    setSaving(true);
    try {
      const medicines = medicinesInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((item) => {
          const match = item.match(/^(.*?)(\d+\s*(?:mg|mcg|ml|g))$/i);
          return match
            ? { medicine_name: match[1].trim(), dosage: match[2].trim() }
            : { medicine_name: item };
        });

      const tests = testsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ test_name: name, status: "completed" as const }));

      const allergies = allergiesInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      await createVisit({
        hospital_id: selectedHospital?.catalog_id ?? undefined,
        selected_hospital:
          selectedHospital && selectedHospital.provider !== "carebridge_manual_entry"
            ? {
                provider: selectedHospital.provider,
                provider_place_id: selectedHospital.provider_place_id,
                name: finalHospital,
                facility_type: selectedHospital.facility_type,
                address: selectedHospital.locality ?? null,
                city: selectedHospital.city ?? null,
                state: selectedHospital.state ?? null,
              }
            : undefined,
        hospital_name: finalHospital,
        visit_date: visitDate,
        diagnosis: diagnosis.trim() || undefined,
        medicines,
        tests,
        allergies,
      });
      await onVisitSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save visit");
    } finally {
      setSaving(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const processed = await uploadAndProcessPrescription(file);
      onPrescriptionReadyForVerify(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prescription OCR processing failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1a56db] hover:text-[#1545b5] mb-3 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t(lang, "backToDashboard")}</span>
      </button>

      <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_6px_24px_rgba(16,38,78,0.05)] p-5 sm:p-7">
        <div className="mb-5">
          <h1 className="text-2xl font-bold text-[#16243d]">{t(lang, "addNewVisit")}</h1>
          <p className="text-sm text-[#5a6b84] mt-0.5">{t(lang, "recordLatestVisit")}</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 text-xs font-medium text-[#b91c1c]">
            {error}
          </div>
        )}

        {/* Live Safety Alerts */}
        {liveAlerts.length > 0 && (
          <div className="mb-4 space-y-2">
            {liveAlerts.map((alert, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-4 py-3 border flex items-start gap-2.5 text-xs ${
                  alert.alert_type === "allergy_clash"
                    ? "bg-[#fef2f2] border-[#fecaca] text-[#991b1b]"
                    : "bg-[#eafaf0] border-[#bbf7d0] text-[#166534]"
                }`}
              >
                {alert.alert_type === "allergy_clash" ? (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#dc2626]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16a34a]" />
                )}
                <div>
                  <p className="font-bold">{alert.title}</p>
                  <p className="mt-0.5">{alert.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          {/* Hospital */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-sm font-semibold text-[#16243d]">
                {t(lang, "hospitalRequired")}
              </label>
              {onOpenHospitalDiscovery && (
                <button
                  type="button"
                  onClick={onOpenHospitalDiscovery}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a56db] hover:text-[#1545b5] bg-[#eef4ff] px-2.5 py-1 rounded-lg cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{t(lang, "discoverHospitalQuickBtn")}</span>
                </button>
              )}
            </div>

            {selectedHospital ? (
              <div className="rounded-xl border border-[#bfd5fb] bg-[#eef4ff] p-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wide text-[#1a56db]">
                    {t(lang, "selectedFromDiscoveryBadge")}
                  </span>
                  <p className="text-sm font-bold text-[#16243d]">
                    {selectedHospital.hospital_name || selectedHospital.name}
                  </p>
                  {(selectedHospital.locality || selectedHospital.city || selectedHospital.state) && (
                    <p className="text-xs text-[#4a5c78]">
                      {[selectedHospital.locality, selectedHospital.city, selectedHospital.state]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  )}
                </div>
                {onClearSelectedHospital && (
                  <button
                    type="button"
                    onClick={onClearSelectedHospital}
                    title={t(lang, "clearSelectionBtn")}
                    className="p-1.5 rounded-lg bg-white border border-[#c7daf7] text-[#4a5c78] hover:text-[#16243d] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <>
                <select
                  value={hospital}
                  onChange={(e) => setHospital(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
                >
                  {HOSPITALS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                  <option value="__other__">{t(lang, "otherNotListedOption")}</option>
                </select>
                {hospital === "__other__" && (
                  <input
                    type="text"
                    value={customHospital}
                    onChange={(e) => setCustomHospital(e.target.value)}
                    placeholder="Enter hospital name"
                    className="mt-2 w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-white text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25"
                  />
                )}
              </>
            )}
          </div>

          {/* Visit Date */}
          <div>
            <label className="block text-sm font-semibold text-[#16243d] mb-1.5">
              {t(lang, "visitDateRequired")}
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#1a56db] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
              />
            </div>
          </div>

          {/* Diagnosis */}
          <div>
            <label className="block text-sm font-semibold text-[#16243d] mb-1.5">
              {t(lang, "diagnosis")}
            </label>
            <textarea
              rows={2}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder={t(lang, "diagnosisPlaceholder")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#8697ae] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
            />
          </div>

          {/* Medicines & Tests Done (2-column) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm font-semibold text-[#16243d] mb-1.5">
                {t(lang, "medicines")}
              </label>
              <input
                type="text"
                value={medicinesInput}
                onChange={(e) => setMedicinesInput(e.target.value)}
                placeholder={t(lang, "medicinesPlaceholder")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#8697ae] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#16243d] mb-1.5">
                {t(lang, "testsDone")}
              </label>
              <input
                type="text"
                value={testsInput}
                onChange={(e) => setTestsInput(e.target.value)}
                placeholder={t(lang, "testsPlaceholder")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#8697ae] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
              />
            </div>
          </div>

          {/* Allergies */}
          <div>
            <label className="block text-sm font-semibold text-[#16243d] mb-1.5">
              {t(lang, "allergiesIfAny")}
            </label>
            <input
              type="text"
              value={allergiesInput}
              onChange={(e) => setAllergiesInput(e.target.value)}
              placeholder={t(lang, "allergiesPlaceholder")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#8697ae] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
            />
          </div>

          {/* Upload Prescription / Report Box (PaddleOCR + Groq Pipeline) */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            onChange={handleFileSelected}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-xl border-2 border-dashed border-[#c7daf7] bg-[#f4f8ff] hover:bg-[#e9f1ff] py-4 px-4 flex flex-col items-center justify-center gap-1 transition cursor-pointer"
          >
            {uploading ? (
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1a56db]">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Running PaddleOCR & Groq Extraction...</span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1a56db]">
                  <Camera className="w-5 h-5" />
                  <span>{t(lang, "uploadPrescription")}</span>
                </div>
                <span className="text-xs text-[#5a6b84]">{t(lang, "orTakePhoto")}</span>
              </>
            )}
          </button>

          {/* Save & Cancel Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="submit"
              disabled={saving || uploading}
              className="py-3 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              {saving ? "..." : t(lang, "saveVisit")}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="py-3 rounded-xl border border-[#d5e1f2] bg-white hover:bg-[#f4f7fc] text-[#16243d] text-sm font-semibold transition cursor-pointer"
            >
              {t(lang, "cancel")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
