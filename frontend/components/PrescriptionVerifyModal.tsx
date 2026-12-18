"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { t } from "@/lib/i18n";
import {
  checkSafety,
  getPrescriptionFileUrl,
  reextractPrescriptionText,
  verifyPrescriptionDocument,
} from "@/services/api";
import {
  Language,
  MedicalTest,
  Medicine,
  PrescriptionDocument,
  SafetyAlert,
} from "@/types/carebridge";

interface PrescriptionVerifyModalProps {
  lang: Language;
  document: PrescriptionDocument;
  onClose: () => void;
  onVerifiedSaved: () => Promise<void>;
}

export function PrescriptionVerifyModal({
  lang,
  document,
  onClose,
  onVerifiedSaved,
}: PrescriptionVerifyModalProps) {
  const ext = document.extracted_data;

  const [hospitalName, setHospitalName] = useState(ext?.hospital_name || "");
  const [doctorName, setDoctorName] = useState(ext?.doctor_name || "");
  const [visitDate, setVisitDate] = useState(ext?.prescription_date || "");
  const [diagnosis, setDiagnosis] = useState(ext?.diagnosis || "");
  const [followUp, setFollowUp] = useState(ext?.follow_up || "");
  const [allergiesText, setAllergiesText] = useState(
    (ext?.allergies_mentioned || []).join(", ")
  );
  const [dirtyFields, setDirtyFields] = useState<Set<string>>(() => new Set());

  const markDirty = (field: string) => {
    setDirtyFields((prev) => {
      if (prev.has(field)) return prev;
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  };

  const [medicines, setMedicines] = useState<
    (Medicine & { verification_required?: boolean })[]
  >(
    (ext?.medicines || []).map((m) => ({
      medicine_name: m.name,
      dosage: m.dosage || "",
      frequency: m.frequency || "",
      duration: m.duration || "",
      instructions: m.instructions || "",
      verification_required: m.verification_required,
    }))
  );

  const [tests, setTests] = useState<MedicalTest[]>(
    (ext?.tests || []).map((test) => ({
      test_name: test.name,
      status: test.status || "ordered",
      result: test.result || "",
    }))
  );

  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refilling, setRefilling] = useState(false);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [safetyAlerts, setSafetyAlerts] = useState<SafetyAlert[]>([]);

  const [extractedTextDraft, setExtractedTextDraft] = useState(document.extracted_text || "");
  const [uncertainFields, setUncertainFields] = useState<string[]>(ext?.uncertain_fields || []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const medNames = medicines.map((m) => m.medicine_name).filter(Boolean);
    const testNames = tests.map((x) => x.test_name).filter(Boolean);
    if (medNames.length === 0 && testNames.length === 0) return;

    checkSafety(medNames, testNames)
      .then((res) => setSafetyAlerts(res.alerts))
      .catch(() => {});
  }, [medicines, tests]);

  const previewUrl =
    document.local_preview_url || getPrescriptionFileUrl(document.document_id);
  const isPdf = document.mime_type === "application/pdf";

  const allergyAlerts = safetyAlerts.filter((a) => a.alert_type === "allergy_clash");
  const repeatAlerts = safetyAlerts.filter((a) => a.alert_type !== "allergy_clash");

  const handleConfirm = async () => {
    if (!hospitalName.trim() || !visitDate.trim()) {
      setError(t(lang, "verifyRequiredFieldsError"));
      return;
    }
    if (!confirmed) {
      setError(t(lang, "verifyConfirmCheckboxError"));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await verifyPrescriptionDocument(document.document_id, {
        hospital_name: hospitalName.trim(),
        doctor_name: doctorName.trim() || undefined,
        visit_date: visitDate.trim(),
        diagnosis: diagnosis.trim() || undefined,
        follow_up_date: followUp.trim() || undefined,
        medicines: medicines.filter((m) => m.medicine_name.trim()),
        tests: tests.filter((test) => test.test_name.trim()),
        allergies: allergiesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        confirmed: true,
        action: "verify",
      });
      await onVerifiedSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save verified prescription");
    } finally {
      setSaving(false);
    }
  };

  const handleRefillFromText = async () => {
    const cleaned = extractedTextDraft.trim();
    if (!cleaned) {
      setError(t(lang, "reExtractEmptyError"));
      return;
    }

    setError(null);
    setDraftNote(null);
    setRefilling(true);
    try {
      const updatedDoc = await reextractPrescriptionText(document.document_id, cleaned);
      const nextExt = updatedDoc.extracted_data;
      if (!nextExt) {
        throw new Error("Could not extract structured fields from the edited text.");
      }

      const overwriteAll =
        dirtyFields.size === 0 ||
        (typeof window !== "undefined" && window.confirm(t(lang, "reExtractOverwriteConfirm")));

      if (overwriteAll || !dirtyFields.has("hospital_name")) {
        setHospitalName(nextExt.hospital_name || "");
      }
      if (overwriteAll || !dirtyFields.has("doctor_name")) {
        setDoctorName(nextExt.doctor_name || "");
      }
      if (overwriteAll || !dirtyFields.has("prescription_date")) {
        setVisitDate(nextExt.prescription_date || "");
      }
      if (overwriteAll || !dirtyFields.has("diagnosis")) {
        setDiagnosis(nextExt.diagnosis || "");
      }
      if (overwriteAll || !dirtyFields.has("follow_up")) {
        setFollowUp(nextExt.follow_up || "");
      }
      if (overwriteAll || !dirtyFields.has("allergies")) {
        setAllergiesText((nextExt.allergies_mentioned || []).join(", "));
      }
      if (overwriteAll || !dirtyFields.has("medicines")) {
        setMedicines(
          (nextExt.medicines || []).map((m) => ({
            medicine_name: m.name,
            dosage: m.dosage || "",
            frequency: m.frequency || "",
            duration: m.duration || "",
            instructions: m.instructions || "",
            verification_required: m.verification_required,
          }))
        );
      }
      if (overwriteAll || !dirtyFields.has("tests")) {
        setTests(
          (nextExt.tests || []).map((test) => ({
            test_name: test.name,
            status: test.status || "ordered",
            result: test.result || "",
          }))
        );
      }

      if (overwriteAll) {
        setDirtyFields(new Set());
      }
      setUncertainFields(nextExt.uncertain_fields || []);
      setConfirmed(false);
      setDraftNote(t(lang, "reExtractSuccessNote"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to re-fill form from edited text");
    } finally {
      setRefilling(false);
    }
  };

  const handleReject = async () => {
    setSaving(true);
    try {
      await verifyPrescriptionDocument(document.document_id, {
        hospital_name: hospitalName.trim() || undefined,
        visit_date: visitDate.trim() || undefined,
        medicines: [],
        tests: [],
        allergies: [],
        confirmed: false,
        action: "reject",
      });
      onClose();
    } catch {
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
      className="fixed inset-0 z-50 cb-backdrop bg-ink/60 flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="bg-surface cb-modal-panel w-full max-w-6xl rounded-card border border-border shadow-elevated overflow-hidden h-[92dvh] lg:h-[88dvh] flex flex-col">
        {/* High-Contrast Dark Header Bar */}
        <div className="bg-ink text-white px-4 sm:px-6 py-3.5 flex items-start sm:items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="w-5 h-5 text-clinical-teal-border shrink-0" />
              <h2 id="verify-modal-title" className="text-base sm:text-lg font-bold text-white break-words">
                {t(lang, "verifyTitle")}
              </h2>
              <span className="cb-badge px-2.5 py-0.5 rounded-full bg-white/10 border border-white/20 text-clinical-teal-border">
                {document.ocr_provider || "PaddleOCR + Groq"}
              </span>
              {uncertainFields.length > 0 && (
                <span className="cb-num cb-badge px-2 py-0.5 rounded-full bg-caution-badge text-white">
                  {uncertainFields.length} Uncertain
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-0.5 break-words">{t(lang, "verifySub")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close prescription verification"
            className="cb-focus-on-dark transition-transform duration-150 active:scale-[0.99] min-w-[44px] min-h-[44px] flex items-center justify-center rounded-badge text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Split-Pane Gate: Left Document Preview + Right Structured Editable Fields */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Left Pane: Document Preview & Raw OCR Reference */}
          <div className="lg:col-span-5 min-w-0 lg:h-full lg:overflow-y-auto bg-surface-subtle border-b lg:border-b-0 lg:border-r border-border p-4 sm:p-5 space-y-4">
            <div className="bg-surface rounded-control border border-border p-3 min-w-0 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-2.5 min-w-0">
                <p className="text-xs font-bold text-ink flex items-center gap-1.5 min-w-0">
                  <FileText className="w-4 h-4 text-clinical-blue shrink-0" />
                  <span className="truncate">{document.original_filename}</span>
                </p>
                <span className="cb-badge px-2 py-0.5 bg-surface-muted border border-border text-ink-secondary shrink-0">
                  Original
                </span>
              </div>
              {isPdf ? (
                <div className="rounded-badge bg-surface-subtle border border-border p-8 text-center text-xs text-ink-muted break-words">
                  PDF uploaded:{" "}
                  <span className="font-semibold text-ink">{document.original_filename}</span>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Uploaded prescription"
                  className="w-full max-h-72 lg:max-h-[400px] object-contain rounded-badge bg-surface-subtle border border-border"
                />
              )}
            </div>

            <div className="bg-surface rounded-control border border-border p-3 min-w-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-ink">PaddleOCR Extracted Text</p>
                <span className="cb-badge px-2 py-0.5 bg-surface-muted border border-border text-ink-muted shrink-0">
                  {t(lang, "extractedTextDraftBadge")}
                </span>
              </div>
              <textarea
                aria-label="Editable prescription extracted text"
                value={extractedTextDraft}
                onChange={(e) => setExtractedTextDraft(e.target.value)}
                rows={7}
                className="w-full text-[11px] leading-relaxed text-ink-secondary font-mono bg-surface-subtle border border-border rounded-badge p-2.5 focus:outline-none focus:ring-2 focus:ring-clinical-blue/25 focus:border-clinical-blue"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="cb-caption">
                  Edit unclear text, then re-fill without saving
                </span>
                <button
                  type="button"
                  disabled={refilling || saving}
                  onClick={() => void handleRefillFromText()}
                  className="cb-btn-soft min-h-[38px] px-3 py-1.5 text-xs shrink-0"
                >
                  {refilling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {refilling ? t(lang, "reExtractingLabel") : t(lang, "reExtractButton")}
                  </span>
                </button>
              </div>
              {draftNote && (
                <p className="text-[11px] font-medium text-clinical-blue-ink bg-clinical-blue-soft border border-clinical-blue-border rounded-badge px-2.5 py-1.5">
                  {draftNote}
                </p>
              )}
            </div>
          </div>

          {/* Right Pane: Structured Editable Fields with Uncertainty Badges */}
          <div className="lg:col-span-7 min-w-0 lg:h-full lg:overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Pinned Allergy Clash & 30-day Repeat Test Severity Banners */}
            {allergyAlerts.map((alert, idx) => (
              <div
                key={`clash-${idx}`}
                role="alert"
                className="cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent px-3.5 py-3 text-xs flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-allergy-accent cb-alert-icon-pulse" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="cb-badge px-2 py-0.5 bg-allergy-accent text-white uppercase tracking-wider">
                      Allergy Clash
                    </span>
                    {alert.item && (
                      <span className="cb-badge px-2 py-0.5 bg-allergy-pill border border-allergy-border text-allergy-text">
                        {alert.item}
                      </span>
                    )}
                  </div>
                  <p className="font-bold text-allergy-text mt-1">{alert.title}</p>
                  <p className="text-allergy-strong mt-0.5">{alert.message}</p>
                </div>
              </div>
            ))}

            {repeatAlerts.map((alert, idx) => (
              <div
                key={`repeat-${idx}`}
                role="status"
                className="cb-status-caution cb-alert-enter border-l-4 border-l-caution-accent px-3.5 py-2.5 text-xs flex items-start gap-2"
              >
                <Repeat className="w-4 h-4 shrink-0 mt-0.5 text-caution-accent" />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="cb-badge px-1.5 py-0.5 bg-caution-badge text-white uppercase tracking-wider">
                      30-day Repeat Test
                    </span>
                    <p className="font-bold">{alert.title}</p>
                  </div>
                  <p className="mt-0.5">{alert.message}</p>
                </div>
              </div>
            ))}

            {uncertainFields.length > 0 && (
              <div className="cb-status-caution cb-alert-enter px-3.5 py-2.5 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-caution-accent shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Uncertain fields detected:</span>{" "}
                  {uncertainFields.join(", ")}. Compare highlighted fields against the original prescription on the left.
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className="cb-status-allergy cb-alert-enter px-3.5 py-2.5 text-xs font-semibold">
                {error}
              </div>
            )}

            {/* Visit Metadata Section */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="verify-hospital" className="block cb-label">
                    Hospital Name *
                  </label>
                  {(!hospitalName.trim() ||
                    (!dirtyFields.has("hospital_name") &&
                      uncertainFields.includes("hospital_name"))) && (
                    <span className="cb-badge px-1.5 py-0.5 bg-caution-bg border border-caution-border text-caution-text">
                      {t(lang, "verifyFillRequiredBadge")}
                    </span>
                  )}
                </div>
                <input
                  id="verify-hospital"
                  type="text"
                  value={hospitalName}
                  placeholder="Enter hospital or clinic name"
                  onChange={(e) => {
                    markDirty("hospital_name");
                    setHospitalName(e.target.value);
                  }}
                  className={`cb-input px-3 py-2 ${
                    !hospitalName.trim() ||
                    (!dirtyFields.has("hospital_name") &&
                      uncertainFields.includes("hospital_name"))
                      ? "border-caution-accent bg-caution-bg"
                      : "bg-surface"
                  }`}
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="verify-date" className="block cb-label">
                    Visit Date *
                  </label>
                  {(!visitDate.trim() ||
                    (!dirtyFields.has("prescription_date") &&
                      uncertainFields.includes("prescription_date"))) && (
                    <span className="cb-badge px-1.5 py-0.5 bg-caution-bg border border-caution-border text-caution-text">
                      {t(lang, "verifyFillRequiredBadge")}
                    </span>
                  )}
                </div>
                <input
                  id="verify-date"
                  type="date"
                  value={visitDate}
                  onChange={(e) => {
                    markDirty("prescription_date");
                    setVisitDate(e.target.value);
                  }}
                  className={`cb-input cb-data px-3 py-2 ${
                    !visitDate.trim() ||
                    (!dirtyFields.has("prescription_date") &&
                      uncertainFields.includes("prescription_date"))
                      ? "border-caution-accent bg-caution-bg"
                      : "bg-surface"
                  }`}
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="verify-doctor" className="block cb-label">
                    Doctor Name
                  </label>
                  {(!doctorName.trim() ||
                    (!dirtyFields.has("doctor_name") &&
                      uncertainFields.includes("doctor_name"))) && (
                    <span className="cb-badge px-1.5 py-0.5 bg-caution-bg border border-caution-border text-caution-text">
                      {t(lang, "verifyFillRequiredBadge")}
                    </span>
                  )}
                </div>
                <input
                  id="verify-doctor"
                  type="text"
                  value={doctorName}
                  placeholder="Enter doctor name if visible"
                  onChange={(e) => {
                    markDirty("doctor_name");
                    setDoctorName(e.target.value);
                  }}
                  className={`cb-input px-3 py-2 ${
                    !doctorName.trim() ||
                    (!dirtyFields.has("doctor_name") &&
                      uncertainFields.includes("doctor_name"))
                      ? "border-caution-accent bg-caution-bg"
                      : "bg-surface"
                  }`}
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="verify-diagnosis" className="block cb-label">
                    Diagnosis
                  </label>
                  {!dirtyFields.has("diagnosis") && uncertainFields.includes("diagnosis") && (
                    <span className="cb-badge px-1.5 py-0.5 bg-caution-bg border border-caution-border text-caution-text">
                      Uncertain • Verify
                    </span>
                  )}
                </div>
                <input
                  id="verify-diagnosis"
                  type="text"
                  value={diagnosis}
                  onChange={(e) => {
                    markDirty("diagnosis");
                    setDiagnosis(e.target.value);
                  }}
                  className={`cb-input px-3 py-2 ${
                    !dirtyFields.has("diagnosis") && uncertainFields.includes("diagnosis")
                      ? "border-caution-accent bg-caution-bg"
                      : "bg-surface"
                  }`}
                />
              </div>
            </div>

            {/* Medicines Editable Table */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-ink">
                  Extracted Medicines (Verify Dosage & Frequency)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    markDirty("medicines");
                    setMedicines((prev) => [
                      ...prev,
                      { medicine_name: "", dosage: "", frequency: "", duration: "" },
                    ]);
                  }}
                  className="cb-btn-soft min-h-[40px] sm:min-h-[34px] px-3 py-1 text-xs shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Medicine
                </button>
              </div>
              <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 pb-1 text-[11px] font-semibold text-ink-muted">
                <span className="sm:col-span-4">Medicine</span>
                <span className="sm:col-span-3">Dosage</span>
                <span className="sm:col-span-2">Frequency</span>
                <span className="sm:col-span-2">Duration</span>
                <span className="sm:col-span-1 text-center">Del</span>
              </div>
              <div className="space-y-2.5">
                {medicines.map((med, i) => (
                  <div
                    key={i}
                    className={`p-2.5 rounded-control border space-y-2 ${
                      med.verification_required
                        ? "border-caution-border bg-caution-bg"
                        : "border-border bg-surface-subtle"
                    }`}
                  >
                    {med.verification_required && (
                      <span className="cb-badge px-2 py-0.5 bg-surface border border-caution-border text-caution-text">
                        Uncertain dosage • Verify against original
                      </span>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        aria-label={`Medicine ${i + 1} name`}
                        placeholder="Medicine name"
                        value={med.medicine_name}
                        onChange={(e) => {
                          markDirty("medicines");
                          setMedicines((prev) =>
                            prev.map((m, idx) =>
                              idx === i ? { ...m, medicine_name: e.target.value } : m
                            )
                          );
                        }}
                        className="cb-input min-w-0 sm:col-span-4 px-2.5 py-2 sm:py-1.5 bg-surface font-medium"
                      />
                      <input
                        aria-label={`Medicine ${i + 1} dosage`}
                        placeholder="Dosage (e.g. 500 mg)"
                        value={med.dosage || ""}
                        onChange={(e) => {
                          markDirty("medicines");
                          setMedicines((prev) =>
                            prev.map((m, idx) => (idx === i ? { ...m, dosage: e.target.value } : m))
                          );
                        }}
                        className="cb-input cb-data min-w-0 sm:col-span-3 px-2.5 py-2 sm:py-1.5 bg-surface"
                      />
                      <input
                        aria-label={`Medicine ${i + 1} frequency`}
                        placeholder="Frequency"
                        value={med.frequency || ""}
                        onChange={(e) => {
                          markDirty("medicines");
                          setMedicines((prev) =>
                            prev.map((m, idx) =>
                              idx === i ? { ...m, frequency: e.target.value } : m
                            )
                          );
                        }}
                        className="cb-input cb-data min-w-0 sm:col-span-2 px-2.5 py-2 sm:py-1.5 bg-surface"
                      />
                      <input
                        aria-label={`Medicine ${i + 1} duration`}
                        placeholder="Duration"
                        value={med.duration || ""}
                        onChange={(e) => {
                          markDirty("medicines");
                          setMedicines((prev) =>
                            prev.map((m, idx) =>
                              idx === i ? { ...m, duration: e.target.value } : m
                            )
                          );
                        }}
                        className="cb-input cb-data min-w-0 sm:col-span-2 px-2.5 py-2 sm:py-1.5 bg-surface"
                      />
                      <button
                        type="button"
                        aria-label={`Remove medicine ${i + 1}`}
                        onClick={() => {
                          markDirty("medicines");
                          setMedicines((prev) => prev.filter((_, idx) => idx !== i));
                        }}
                        className="cb-interactive sm:col-span-1 min-h-[44px] sm:min-h-[34px] w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-allergy-text hover:bg-allergy-bg border border-allergy-border/60 sm:border-transparent rounded-badge cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="sm:hidden">Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tests Editable List */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-ink">
                  Medical Tests (Ordered vs Completed)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    markDirty("tests");
                    setTests((prev) => [...prev, { test_name: "", status: "ordered" }]);
                  }}
                  className="cb-btn-soft min-h-[40px] sm:min-h-[34px] px-3 py-1 text-xs shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Test
                </button>
              </div>
              <div className="space-y-2">
                {tests.map((test, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 cb-card-subtle"
                  >
                    <input
                      aria-label={`Test ${i + 1} name`}
                      placeholder="Test name"
                      value={test.test_name}
                      onChange={(e) => {
                        markDirty("tests");
                        setTests((prev) =>
                          prev.map((x, idx) =>
                            idx === i ? { ...x, test_name: e.target.value } : x
                          )
                        );
                      }}
                      className="cb-input min-w-0 sm:col-span-7 px-2.5 py-2 sm:py-1.5 bg-surface"
                    />
                    <select
                      aria-label={`Test ${i + 1} status`}
                      value={test.status}
                      onChange={(e) => {
                        markDirty("tests");
                        setTests((prev) =>
                          prev.map((x, idx) =>
                            idx === i
                              ? { ...x, status: e.target.value as MedicalTest["status"] }
                              : x
                          )
                        );
                      }}
                      className="cb-input min-w-0 sm:col-span-4 px-2.5 py-2 sm:py-1.5 bg-surface"
                    >
                      <option value="ordered">Ordered</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                    <button
                      type="button"
                      aria-label={`Remove test ${i + 1}`}
                      onClick={() => {
                        markDirty("tests");
                        setTests((prev) => prev.filter((_, idx) => idx !== i));
                      }}
                      className="cb-interactive sm:col-span-1 min-h-[44px] sm:min-h-[34px] w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-allergy-text hover:bg-allergy-bg border border-allergy-border/60 sm:border-transparent rounded-badge cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="verify-allergies" className="block cb-label mb-1">
                  Allergies Mentioned
                </label>
                <input
                  id="verify-allergies"
                  type="text"
                  value={allergiesText}
                  onChange={(e) => {
                    markDirty("allergies");
                    setAllergiesText(e.target.value);
                  }}
                  placeholder="e.g. Penicillin"
                  className="cb-input px-3 py-2 bg-surface"
                />
              </div>
              <div>
                <label htmlFor="verify-followup" className="block cb-label mb-1">
                  Follow-up
                </label>
                <input
                  id="verify-followup"
                  type="text"
                  value={followUp}
                  onChange={(e) => {
                    markDirty("follow_up");
                    setFollowUp(e.target.value);
                  }}
                  placeholder="e.g. in 1 month"
                  className="cb-input px-3 py-2 bg-surface"
                />
              </div>
            </div>

            {/* Patient Verification Gate (PRD Section 7.5) */}
            <label
              className={`flex items-start gap-2.5 p-3.5 rounded-control border-2 cursor-pointer transition ${
                confirmed
                  ? "bg-verified-bg border-verified-border text-verified-text"
                  : "bg-clinical-blue-soft border-clinical-blue-border text-clinical-blue-ink"
              }`}
            >
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-clinical-blue shrink-0 rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clinical-blue"
              />
              <span className="text-xs font-semibold leading-relaxed flex-1">
                I have reviewed the extracted medicines, dosages, tests, and diagnosis against my original prescription and confirm they are accurate.
              </span>
              {confirmed && <ShieldCheck className="w-4 h-4 text-verified-accent shrink-0 mt-0.5" />}
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-border bg-surface-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <span className="hidden sm:inline cb-caption">
            Human verification required before saving to history
          </span>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 sm:ml-auto">
            <button
              type="button"
              disabled={saving}
              onClick={handleReject}
              className="cb-interactive min-h-[44px] px-4 py-2 rounded-control border border-allergy-border bg-surface text-allergy-text hover:bg-allergy-bg text-sm font-semibold cursor-pointer"
            >
              {t(lang, "rejectDocument")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirm}
              className="cb-btn-primary min-h-[44px] px-5 py-2 text-sm shadow-xs"
            >
              {saving ? "Saving..." : t(lang, "confirmAndSave")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
