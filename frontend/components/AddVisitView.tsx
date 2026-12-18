"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  Camera,
  FileScan,
  Loader2,
  Repeat,
  Sparkles,
  X,
} from "lucide-react";
import { t } from "@/lib/i18n";
import {
  checkSafety,
  createVisit,
  PrescriptionUploadStep,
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
  compact?: boolean;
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
  compact = false,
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
  const [uploadStep, setUploadStep] = useState<PrescriptionUploadStep>("reading");
  const [error, setError] = useState<string | null>(null);
  const [liveAlerts, setLiveAlerts] = useState<SafetyAlert[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    setUploadStep("reading");
    try {
      const processed = await uploadAndProcessPrescription(file, (step) => {
        setUploadStep(step);
      });
      onPrescriptionReadyForVerify(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prescription OCR processing failed");
    } finally {
      setUploading(false);
      setUploadStep("reading");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      {!compact && (
        <div>
          <button
            type="button"
            onClick={onBack}
            className="cb-interactive inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] text-sm font-medium text-clinical-blue hover:text-clinical-blue-dark mb-1 cursor-pointer rounded-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t(lang, "backToDashboard")}</span>
          </button>
          <h1 className="cb-title-page">{t(lang, "addNewVisit")}</h1>
          <p className="text-sm text-ink-muted mt-0.5">{t(lang, "recordLatestVisit")}</p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent px-4 py-3 text-xs font-medium"
        >
          {error}
        </div>
      )}

      <div className={compact ? "space-y-4" : "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"}>
        {/* Prescription OCR Upload Sheet */}
        <div className={compact ? "cb-card p-4 space-y-3" : "lg:col-span-5 cb-card p-5 space-y-4"}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="cb-badge px-2 py-0.5 bg-clinical-teal-soft border border-clinical-teal-border text-clinical-teal-ink mb-1">
                <Sparkles className="w-3 h-3 text-clinical-teal" />
                <span>PaddleOCR + Groq</span>
              </span>
              <h2 className="cb-title-card">{t(lang, "uploadPrescription")}</h2>
            </div>
            <FileScan className="w-5 h-5 text-clinical-teal shrink-0" />
          </div>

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
            className="group cb-dropzone w-full rounded-control border-2 border-dashed border-clinical-teal-border bg-clinical-teal-soft/55 hover:bg-clinical-teal-soft py-6 px-4 flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-65"
          >
            {uploading ? (
              <div className="flex flex-col items-center gap-2 text-sm font-semibold text-clinical-teal-ink">
                <Loader2 className="w-6 h-6 animate-spin text-clinical-teal" />
                <span>
                  {uploadStep === "extracting"
                    ? t(lang, "progressFillingForm")
                    : t(lang, "progressReadingImage")}
                </span>
              </div>
            ) : (
              <>
                <div className="w-10 h-10 rounded-full bg-surface border border-clinical-teal-border flex items-center justify-center shadow-xs transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:scale-105 motion-reduce:transform-none">
                  <Camera className="w-5 h-5 text-clinical-teal" />
                </div>
                <span className="text-sm font-bold text-clinical-blue text-center">
                  {t(lang, "uploadPrescription")}
                </span>
                <span className="cb-caption text-center">{t(lang, "orTakePhoto")}</span>
              </>
            )}
          </button>

          {!compact && (
            <p className="cb-caption border-t border-border pt-3">
              Upload opens the side-by-side OCR verification gate so you can confirm dosages and tests before saving.
            </p>
          )}
        </div>

        {/* Structured Clinical Form Sheet */}
        <div className={compact ? "cb-card p-4 sm:p-5" : "lg:col-span-7 cb-card p-5 sm:p-6"}>
          {liveAlerts.length > 0 && (
            <div className="mb-4 space-y-2">
              {liveAlerts.map((alert, idx) => (
                <div
                  key={idx}
                  role={alert.alert_type === "allergy_clash" ? "alert" : "status"}
                  className={`cb-alert-enter px-4 py-3 flex items-start gap-2.5 text-xs ${
                    alert.alert_type === "allergy_clash"
                      ? "cb-status-allergy border-l-4 border-l-allergy-accent"
                      : "cb-status-caution border-l-4 border-l-caution-accent"
                  }`}
                >
                  {alert.alert_type === "allergy_clash" ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-allergy-accent cb-alert-icon-pulse" />
                  ) : (
                    <Repeat className="w-4 h-4 shrink-0 mt-0.5 text-caution-accent" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`cb-badge px-1.5 py-0.5 uppercase tracking-wider ${
                          alert.alert_type === "allergy_clash"
                            ? "bg-allergy-accent text-white"
                            : "bg-caution-badge text-white"
                        }`}
                      >
                        {alert.alert_type === "allergy_clash"
                          ? "Allergy Clash"
                          : "30-day Repeat Test"}
                      </span>
                      <p className="font-bold">{alert.title}</p>
                    </div>
                    <p className="mt-1">{alert.message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="visit-hospital-select"
                  className="block text-sm font-semibold text-ink"
                >
                  {t(lang, "hospitalRequired")}
                </label>
                {onOpenHospitalDiscovery && (
                  <button
                    type="button"
                    onClick={onOpenHospitalDiscovery}
                    className="cb-btn-soft min-h-[40px] sm:min-h-[36px] text-xs px-3 py-1.5"
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t(lang, "discoverHospitalQuickBtn")}</span>
                  </button>
                )}
              </div>

              {selectedHospital ? (
                <div className="rounded-control border border-clinical-blue-border bg-clinical-blue-soft p-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <span className="inline-block text-[11px] font-bold uppercase tracking-wide text-clinical-blue">
                      {t(lang, "selectedFromDiscoveryBadge")}
                    </span>
                    <p className="text-sm font-bold text-ink">
                      {selectedHospital.hospital_name || selectedHospital.name}
                    </p>
                    {(selectedHospital.locality ||
                      selectedHospital.city ||
                      selectedHospital.state) && (
                      <p className="text-xs text-ink-secondary">
                        {[
                          selectedHospital.locality,
                          selectedHospital.city,
                          selectedHospital.state,
                        ]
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
                      aria-label={t(lang, "clearSelectionBtn")}
                      className="cb-interactive min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-badge bg-surface border border-clinical-blue-border text-ink-secondary hover:text-ink cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <select
                    id="visit-hospital-select"
                    value={hospital}
                    onChange={(e) => setHospital(e.target.value)}
                    className="cb-input px-3.5 py-2.5"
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
                      aria-label="Custom hospital name"
                      placeholder="Enter hospital name"
                      className="cb-input mt-2 px-3.5 py-2.5 bg-surface"
                    />
                  )}
                </>
              )}
            </div>

            <div>
              <label htmlFor="visit-date" className="block text-sm font-semibold text-ink mb-1.5">
                {t(lang, "visitDateRequired")}
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-clinical-blue absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="visit-date"
                  type="date"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="cb-input cb-data pl-10 pr-3.5 py-2.5"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="visit-diagnosis"
                className="block text-sm font-semibold text-ink mb-1.5"
              >
                {t(lang, "diagnosis")}
              </label>
              <textarea
                id="visit-diagnosis"
                rows={2}
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder={t(lang, "diagnosisPlaceholder")}
                className="cb-input px-3.5 py-2.5"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="visit-medicines"
                  className="block text-sm font-semibold text-ink mb-1.5"
                >
                  {t(lang, "medicines")}
                </label>
                <input
                  id="visit-medicines"
                  type="text"
                  value={medicinesInput}
                  onChange={(e) => setMedicinesInput(e.target.value)}
                  placeholder={t(lang, "medicinesPlaceholder")}
                  className="cb-input cb-data px-3.5 py-2.5"
                />
              </div>
              <div>
                <label
                  htmlFor="visit-tests"
                  className="block text-sm font-semibold text-ink mb-1.5"
                >
                  {t(lang, "testsDone")}
                </label>
                <input
                  id="visit-tests"
                  type="text"
                  value={testsInput}
                  onChange={(e) => setTestsInput(e.target.value)}
                  placeholder={t(lang, "testsPlaceholder")}
                  className="cb-input px-3.5 py-2.5"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="visit-allergies"
                className="block text-sm font-semibold text-ink mb-1.5"
              >
                {t(lang, "allergiesIfAny")}
              </label>
              <input
                id="visit-allergies"
                type="text"
                value={allergiesInput}
                onChange={(e) => setAllergiesInput(e.target.value)}
                placeholder={t(lang, "allergiesPlaceholder")}
                className="cb-input px-3.5 py-2.5"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || uploading}
                className="cb-btn-primary min-h-[44px] py-3 text-sm shadow-xs"
              >
                {saving ? "..." : t(lang, "saveVisit")}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="cb-btn-secondary min-h-[44px] py-3 text-sm"
              >
                {t(lang, "cancel")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
