"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { t } from "@/lib/i18n";
import {
  checkSafety,
  getPrescriptionFileUrl,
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

  const [hospitalName, setHospitalName] = useState(ext?.hospital_name || "SSKM Hospital");
  const [doctorName, setDoctorName] = useState(ext?.doctor_name || "");
  const [visitDate, setVisitDate] = useState(
    ext?.prescription_date || new Date().toISOString().slice(0, 10)
  );
  const [diagnosis, setDiagnosis] = useState(ext?.diagnosis || "");
  const [followUp, setFollowUp] = useState(ext?.follow_up || "");
  const [allergiesText, setAllergiesText] = useState(
    (ext?.allergies_mentioned || []).join(", ")
  );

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
  const [error, setError] = useState<string | null>(null);
  const [safetyAlerts, setSafetyAlerts] = useState<SafetyAlert[]>([]);

  const uncertainFields = ext?.uncertain_fields || [];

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

  const handleConfirm = async () => {
    if (!confirmed) {
      setError("Please check the verification confirmation box before saving.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await verifyPrescriptionDocument(document.document_id, {
        hospital_name: hospitalName.trim() || "Unknown Hospital",
        doctor_name: doctorName.trim() || undefined,
        visit_date: visitDate,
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

  const handleReject = async () => {
    setSaving(true);
    try {
      await verifyPrescriptionDocument(document.document_id, {
        hospital_name: hospitalName || "Unknown",
        visit_date: visitDate,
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
    <div className="fixed inset-0 z-50 bg-[#0f172a]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white w-full max-w-5xl rounded-2xl border border-[#dce7f7] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#e3ebf6] flex items-center justify-between bg-[#f8fbff]">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#1a56db]" />
              <h2 className="text-lg font-bold text-[#16243d]">
                {t(lang, "verifyTitle")}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#eef4ff] text-[#1a56db] text-[11px] font-semibold">
                {document.ocr_provider || "PaddleOCR + Groq"}
              </span>
            </div>
            <p className="text-xs text-[#5a6b84] mt-0.5">{t(lang, "verifySub")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748b] hover:bg-[#eef4ff] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Split Original Prescription & Editable Extracted Fields */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Original Prescription & Raw OCR Text */}
          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-xl border border-[#e3ebf6] bg-[#f8fbff] p-3">
              <p className="text-xs font-bold text-[#16243d] mb-2 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#1a56db]" />
                <span>Original Prescription ({document.original_filename})</span>
              </p>
              {isPdf ? (
                <div className="rounded-lg bg-white border border-[#e3ebf6] p-6 text-center text-xs text-[#5a6b84]">
                  PDF uploaded: <span className="font-semibold">{document.original_filename}</span>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Uploaded prescription"
                  className="w-full max-h-64 object-contain rounded-lg bg-white border border-[#e3ebf6]"
                />
              )}
            </div>

            <div className="rounded-xl border border-[#e3ebf6] bg-[#fafcff] p-3">
              <p className="text-xs font-bold text-[#16243d] mb-1.5">
                PaddleOCR Extracted Text
              </p>
              <pre className="text-[11px] text-[#334155] whitespace-pre-wrap font-mono bg-white border border-[#e3ebf6] rounded-lg p-2.5 max-h-48 overflow-y-auto">
                {document.extracted_text || "No OCR text available."}
              </pre>
            </div>
          </div>

          {/* Right: Editable Fields + Uncertain Highlights */}
          <div className="lg:col-span-7 space-y-4">
            {error && (
              <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs font-semibold text-[#b91c1c]">
                {error}
              </div>
            )}

            {uncertainFields.length > 0 && (
              <div className="rounded-xl bg-[#fffbeb] border border-[#fde68a] px-3.5 py-2.5 text-xs text-[#92400e] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Uncertain fields detected:</span>{" "}
                  {uncertainFields.join(", ")}. Please verify carefully against the original prescription.
                </div>
              </div>
            )}

            {safetyAlerts.map((alert, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3.5 py-2.5 border text-xs flex items-start gap-2 ${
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
                  <p>{alert.message}</p>
                </div>
              </div>
            ))}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Hospital Name *
                </label>
                <input
                  type="text"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-sm ${
                    uncertainFields.includes("hospital_name")
                      ? "border-[#f59e0b] bg-[#fffbeb]"
                      : "border-[#d5e1f2] bg-white"
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Visit Date *
                </label>
                <input
                  type="date"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#d5e1f2] bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Doctor Name
                </label>
                <input
                  type="text"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#d5e1f2] bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Diagnosis
                </label>
                <input
                  type="text"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-sm ${
                    uncertainFields.includes("diagnosis")
                      ? "border-[#f59e0b] bg-[#fffbeb]"
                      : "border-[#d5e1f2] bg-white"
                  }`}
                />
              </div>
            </div>

            {/* Medicines Editable List */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-[#16243d]">
                  Extracted Medicines (Verify Dosage & Frequency)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setMedicines((prev) => [
                      ...prev,
                      { medicine_name: "", dosage: "", frequency: "", duration: "" },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1a56db] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Medicine
                </button>
              </div>
              <div className="space-y-2">
                {medicines.map((med, i) => (
                  <div
                    key={i}
                    className={`p-2.5 rounded-xl border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${
                      med.verification_required
                        ? "border-[#fbbf24] bg-[#fffdf2]"
                        : "border-[#e3ebf6] bg-[#fafcff]"
                    }`}
                  >
                    <input
                      placeholder="Medicine name"
                      value={med.medicine_name}
                      onChange={(e) =>
                        setMedicines((prev) =>
                          prev.map((m, idx) =>
                            idx === i ? { ...m, medicine_name: e.target.value } : m
                          )
                        )
                      }
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[#d5e1f2] bg-white text-xs font-medium"
                    />
                    <input
                      placeholder="Dosage (e.g. 500 mg)"
                      value={med.dosage || ""}
                      onChange={(e) =>
                        setMedicines((prev) =>
                          prev.map((m, idx) => (idx === i ? { ...m, dosage: e.target.value } : m))
                        )
                      }
                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-[#d5e1f2] bg-white text-xs"
                    />
                    <input
                      placeholder="Frequency"
                      value={med.frequency || ""}
                      onChange={(e) =>
                        setMedicines((prev) =>
                          prev.map((m, idx) =>
                            idx === i ? { ...m, frequency: e.target.value } : m
                          )
                        )
                      }
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-[#d5e1f2] bg-white text-xs"
                    />
                    <input
                      placeholder="Duration"
                      value={med.duration || ""}
                      onChange={(e) =>
                        setMedicines((prev) =>
                          prev.map((m, idx) =>
                            idx === i ? { ...m, duration: e.target.value } : m
                          )
                        )
                      }
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-[#d5e1f2] bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setMedicines((prev) => prev.filter((_, idx) => idx !== i))}
                      className="sm:col-span-1 flex justify-center text-[#dc2626] hover:bg-[#fef2f2] p-1.5 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Tests Editable List */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-[#16243d]">
                  Medical Tests (Ordered vs Completed)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setTests((prev) => [...prev, { test_name: "", status: "ordered" }])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1a56db] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Test
                </button>
              </div>
              <div className="space-y-2">
                {tests.map((test, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-xl border border-[#e3ebf6] bg-[#fafcff]"
                  >
                    <input
                      placeholder="Test name"
                      value={test.test_name}
                      onChange={(e) =>
                        setTests((prev) =>
                          prev.map((x, idx) =>
                            idx === i ? { ...x, test_name: e.target.value } : x
                          )
                        )
                      }
                      className="sm:col-span-7 px-2.5 py-1.5 rounded-lg border border-[#d5e1f2] bg-white text-xs"
                    />
                    <select
                      value={test.status}
                      onChange={(e) =>
                        setTests((prev) =>
                          prev.map((x, idx) =>
                            idx === i
                              ? { ...x, status: e.target.value as MedicalTest["status"] }
                              : x
                          )
                        )
                      }
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[#d5e1f2] bg-white text-xs"
                    >
                      <option value="ordered">Ordered</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setTests((prev) => prev.filter((_, idx) => idx !== i))}
                      className="sm:col-span-1 flex justify-center text-[#dc2626] p-1.5 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Allergies Mentioned
                </label>
                <input
                  type="text"
                  value={allergiesText}
                  onChange={(e) => setAllergiesText(e.target.value)}
                  placeholder="e.g. Penicillin"
                  className="w-full px-3 py-2 rounded-lg border border-[#d5e1f2] bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">
                  Follow-up
                </label>
                <input
                  type="text"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  placeholder="e.g. in 1 month"
                  className="w-full px-3 py-2 rounded-lg border border-[#d5e1f2] bg-white text-sm"
                />
              </div>
            </div>

            {/* Patient Confirmation Gate (PRD Section 7.5) */}
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#eef4ff] border border-[#c7dcff] cursor-pointer">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#1a56db]"
              />
              <span className="text-xs font-medium text-[#1e3a6e]">
                I have reviewed the extracted medicines, dosages, tests, and diagnosis against my original prescription and confirm they are accurate.
              </span>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#e3ebf6] bg-[#f8fbff] flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleReject}
            className="px-4 py-2 rounded-xl border border-[#fecaca] text-[#dc2626] hover:bg-[#fef2f2] text-sm font-semibold cursor-pointer"
          >
            {t(lang, "rejectDocument")}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleConfirm}
            className="px-5 py-2 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] disabled:opacity-60 text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            {saving ? "Saving..." : t(lang, "confirmAndSave")}
          </button>
        </div>
      </div>
    </div>
  );
}
