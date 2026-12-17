"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  ClipboardList,
  Download,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { t } from "@/lib/i18n";
import { fetchDoctorBriefing } from "@/services/api";
import { DoctorBriefing, Language } from "@/types/carebridge";

interface DoctorBriefingViewProps {
  lang: Language;
  onBack: () => void;
}

export function DoctorBriefingView({ lang, onBack }: DoctorBriefingViewProps) {
  const [reason, setReason] = useState("Fever again");
  const [briefing, setBriefing] = useState<DoctorBriefing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBriefing = async (queryText?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDoctorBriefing(queryText);
      setBriefing(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate doctor briefing.");
      setBriefing(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBriefing(reason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDownload = () => {
    if (!briefing) return;
    const blob = new Blob([briefing.summary_text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CareBridge-Briefing-${briefing.patient_code}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1a56db] hover:text-[#1545b5] mb-3 cursor-pointer no-print"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t(lang, "backToDashboard")}</span>
      </button>

      <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_6px_24px_rgba(16,38,78,0.05)] p-5 sm:p-7">
        {/* Heading */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-2xl font-bold text-[#16243d] flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-[#f59e0b]" />
              <span>{t(lang, "doctorBriefingTitle")}</span>
            </h1>
            <p className="text-sm text-[#5a6b84] mt-0.5">
              {t(lang, "doctorBriefingSub")}
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="text-xs font-semibold text-[#1a56db] bg-[#eef4ff] hover:bg-[#dfeaff] px-3 py-1.5 rounded-lg self-start cursor-pointer no-print"
          >
            Print View
          </button>
        </div>

        {/* Context Input */}
        <div className="mb-4 flex gap-2 no-print">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for visit (e.g. Fever again)"
            className="flex-1 px-3.5 py-2 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25"
          />
          <button
            type="button"
            onClick={() => loadBriefing(reason)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d5e1f2] bg-white hover:bg-[#f4f7fc] text-xs font-semibold text-[#16243d] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Update</span>
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] p-4 flex items-start gap-2.5 text-xs text-[#991b1b]">
            <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Briefing Error</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {briefing && (
          <div className="rounded-2xl border border-[#dce7f7] bg-[#f8fbff] overflow-hidden">
            {/* Patient Summary Header */}
            <div className="px-4 py-3.5 bg-[#eef4ff] border-b border-[#dce7f7] flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white border border-[#cfe0fa] flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5 text-[#1a56db]" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#16243d]">
                  {t(lang, "patientSummary")}
                </p>
                <p className="text-xs font-medium text-[#41577a]">
                  {briefing.patient_name}
                  {briefing.age ? `, ${briefing.age} ${t(lang, "yearsOld")}` : ""} • ID:{" "}
                  {briefing.patient_code}
                </p>
              </div>
            </div>

            {/* <100-word Clinical Briefing Summary */}
            <div className="p-4 bg-white border-b border-[#e3ebf6]">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1a56db] mb-1.5">
                {t(lang, "clinicalBriefingSummary")}
              </p>
              <p className="text-sm text-[#16243d] leading-relaxed font-medium">
                {briefing.summary_text}
              </p>
            </div>

            {/* Two-Column Medical History & Recent Visit */}
            <div className="p-4 bg-white grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#f8fbff] border border-[#e3ebf6] p-3.5">
                <h3 className="text-sm font-bold text-[#16243d] mb-2">
                  {t(lang, "keyMedicalHistory")}
                </h3>
                <ul className="space-y-1.5 text-xs font-medium text-[#334155]">
                  {briefing.key_medical_history.length > 0 ? (
                    briefing.key_medical_history.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-[#1a56db] font-bold">+</span>
                        <span>{item}</span>
                      </li>
                    ))
                  ) : (
                    <li className="text-[#64748b]">No history recorded.</li>
                  )}
                </ul>
              </div>

              <div className="rounded-xl bg-[#f8fbff] border border-[#e3ebf6] p-3.5">
                <h3 className="text-sm font-bold text-[#16243d] mb-2">
                  {briefing.recent_visit_label || "Recent Visit"}
                </h3>
                <ul className="space-y-1.5 text-xs font-medium text-[#334155]">
                  {briefing.recent_visit_details.length > 0 ? (
                    briefing.recent_visit_details.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-[#0891b2] font-bold">•</span>
                        <span>{item}</span>
                      </li>
                    ))
                  ) : (
                    <li className="text-[#64748b]">No recent visit recorded.</li>
                  )}
                </ul>
              </div>
            </div>

            {/* Recalled Geniffy Memory Notes */}
            {briefing.memory_highlights.length > 0 && (
              <div className="px-4 pb-4 bg-white">
                <div className="rounded-xl bg-[#f8fbff] border border-[#e3ebf6] p-3.5">
                  <p className="text-xs font-bold text-[#16243d] mb-1.5 flex items-center gap-1.5">
                    <Brain className="w-3.5 h-3.5 text-[#1a56db]" />
                    <span>{t(lang, "recalledMemoryNotes")}</span>
                  </p>
                  <ul className="space-y-1 text-xs text-[#475569]">
                    {briefing.memory_highlights.map((note, idx) => (
                      <li key={idx}>• {note}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Clash-Only Red Allergy Alert Banner */}
            {briefing.allergy_alert_banner && (
              <div className="px-4 pb-4 bg-white">
                <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-3.5 flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-[#dc2626] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-[#991b1b]">
                      {t(lang, "allergyAlert")}
                    </p>
                    <p className="text-xs text-[#7f1d1d] mt-0.5">
                      {briefing.allergy_alert_banner}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Download Summary CTA */}
        <button
          type="button"
          onClick={handleDownload}
          disabled={!briefing}
          className="mt-5 w-full py-3 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer no-print"
        >
          <Download className="w-4 h-4" />
          <span>{t(lang, "downloadSummary")}</span>
        </button>

        <p className="mt-3 text-[11px] text-center text-[#64748b]">
          CareBridge organizes patient-verified history for clinician review and does not generate diagnoses or prescriptions.
        </p>
      </div>
    </div>
  );
}
