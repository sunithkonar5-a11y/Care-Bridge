"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  ClipboardList,
  Clock,
  Download,
  FlaskConical,
  Info,
  Printer,
  RefreshCw,
  ShieldCheck,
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

  const clashAlerts =
    briefing?.safety_alerts.filter((a) => a.alert_type === "allergy_clash") ?? [];
  const nonClashAlerts =
    briefing?.safety_alerts.filter((a) => a.alert_type !== "allergy_clash") ?? [];
  const summaryWordCount = briefing?.summary_text
    ? briefing.summary_text.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <button
          type="button"
          onClick={onBack}
          className="cb-interactive inline-flex items-center gap-1.5 min-h-[38px] text-sm font-medium text-clinical-blue hover:text-clinical-blue-dark cursor-pointer rounded-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t(lang, "backToDashboard")}</span>
        </button>

        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Reason for visit"
            placeholder="Reason for visit (e.g. Fever again)"
            className="cb-input min-w-0 sm:w-64 px-3.5 py-2 bg-surface"
          />
          <button
            type="button"
            onClick={() => loadBriefing(reason)}
            disabled={loading}
            className="cb-btn-secondary min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-xs shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Update</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent p-4 flex items-start gap-2.5 text-xs"
        >
          <AlertTriangle className="w-4 h-4 text-allergy-accent cb-alert-icon-pulse shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Briefing Error</p>
            <p className="mt-0.5 text-allergy-strong">{error}</p>
          </div>
        </div>
      )}

      {loading && !briefing && !error && (
        <div className="cb-card p-6 space-y-4 animate-pulse">
          <div className="h-12 w-full rounded-control bg-surface-muted" />
          <div className="h-24 w-full rounded-control bg-surface-muted" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="h-28 rounded-control bg-surface-muted" />
            <div className="h-28 rounded-control bg-surface-muted" />
          </div>
        </div>
      )}

      {briefing && (
        <div className="cb-card overflow-hidden">
          {/* Editorial Clinical Header */}
          <div className="px-4 sm:px-6 py-4 border-b border-border bg-gradient-to-b from-surface to-surface-subtle/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-control bg-ink text-white shadow-xs ring-1 ring-ink/10 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-clinical-teal-border" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-bold text-ink">
                    {t(lang, "doctorBriefingTitle")}
                  </h1>
                  <span className="cb-badge px-2 py-0.5 bg-surface-subtle border border-border text-ink-secondary">
                    <Clock className="w-3 h-3 text-clinical-teal" />
                    <span>30s Snapshot</span>
                  </span>
                  {summaryWordCount > 0 && (
                    <span className="cb-data cb-badge px-2 py-0.5 bg-surface-subtle border border-border text-ink-muted">
                      {summaryWordCount} words
                    </span>
                  )}
                </div>
                <p className="cb-data text-xs text-ink-muted mt-0.5">
                  {briefing.patient_name}
                  {briefing.age ? `, ${briefing.age} ${t(lang, "yearsOld")}` : ""} · ID:{" "}
                  {briefing.patient_code}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="cb-btn-secondary min-h-[42px] sm:min-h-[38px] px-3.5 py-1.5 text-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="cb-btn-primary min-h-[42px] sm:min-h-[38px] px-3.5 py-1.5 text-xs shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t(lang, "downloadSummary")} (.txt)</span>
              </button>
            </div>
          </div>

          {/* 1. Prominent Allergy Badges & Clash Banner */}
          <div className="px-4 sm:px-6 py-3.5 bg-surface-subtle border-b border-border space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted">
                {t(lang, "allergyLabel")}:
              </span>
              {briefing.active_allergies.length > 0 ? (
                briefing.active_allergies.map((allergy) => (
                  <span
                    key={allergy}
                    className="cb-badge px-2.5 py-1 bg-allergy-pill border border-allergy-border text-allergy-text text-xs"
                  >
                    <AlertTriangle className="w-3 h-3 text-allergy-accent cb-alert-icon-pulse shrink-0" />
                    <span>{allergy}</span>
                  </span>
                ))
              ) : (
                <span className="cb-badge px-2.5 py-1 bg-verified-bg border border-verified-border text-verified-text text-xs">
                  <ShieldCheck className="w-3 h-3 text-verified-accent shrink-0" />
                  <span>{t(lang, "noAllergies")}</span>
                </span>
              )}
            </div>

            {(briefing.allergy_alert_banner || clashAlerts.length > 0) && (
              <div
                role="alert"
                className="cb-status-allergy cb-alert-enter border-2 border-allergy-accent p-3.5 flex items-start gap-2.5"
              >
                <AlertTriangle className="w-5 h-5 text-allergy-accent cb-alert-icon-pulse shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="cb-badge px-2 py-0.5 bg-allergy-accent text-white uppercase tracking-[0.06em] shadow-xs">
                      {t(lang, "allergyAlert")}
                    </span>
                    {clashAlerts.map((c, idx) =>
                      c.item ? (
                        <span
                          key={idx}
                          className="cb-badge px-2 py-0.5 bg-allergy-pill border border-allergy-border text-allergy-text"
                        >
                          {c.item}
                        </span>
                      ) : null
                    )}
                  </div>
                  {briefing.allergy_alert_banner && (
                    <p className="text-xs sm:text-sm font-bold text-allergy-strong leading-snug">
                      {briefing.allergy_alert_banner}
                    </p>
                  )}
                  {clashAlerts.map((c, idx) => (
                    <p key={idx} className="text-xs text-allergy-text leading-snug">
                      {c.message}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. <100-Word Clinical Summary */}
          <div className="px-4 sm:px-6 py-5 border-b border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-clinical-blue flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>{t(lang, "clinicalBriefingSummary")}</span>
              </p>
              <span className="cb-caption">{t(lang, "doctorBriefingSub")}</span>
            </div>
            <p className="max-w-[68ch] text-[15px] sm:text-base text-ink leading-[1.68] font-medium">
              {briefing.summary_text}
            </p>
          </div>

          {/* 3. Hairline-Divided Clinical Evidence Sections (Zero card-in-card nesting) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border bg-surface">
            <div className="p-4 sm:p-6">
              <h2 className="text-xs font-bold uppercase tracking-[0.06em] text-ink-muted mb-2.5">
                {t(lang, "keyMedicalHistory")}
              </h2>
              <ul className="space-y-1.5 text-xs font-medium text-ink-secondary">
                {briefing.key_medical_history.length > 0 ? (
                  briefing.key_medical_history.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-clinical-blue font-bold">+</span>
                      <span>{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-ink-muted">No history recorded.</li>
                )}
              </ul>
            </div>

            <div className="p-4 sm:p-6">
              <h2 className="text-xs font-bold uppercase tracking-[0.06em] text-ink-muted mb-2.5">
                {briefing.recent_visit_label || "Recent Visit"}
              </h2>
              <ul className="space-y-1.5 text-xs font-medium text-ink-secondary">
                {briefing.recent_visit_details.length > 0 ? (
                  briefing.recent_visit_details.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-clinical-teal font-bold">•</span>
                      <span>{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-ink-muted">No recent visit recorded.</li>
                )}
              </ul>
            </div>
          </div>

          {(briefing.recent_tests.length > 0 || briefing.memory_highlights.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-border divide-y sm:divide-y-0 sm:divide-x divide-border bg-surface">
              {briefing.recent_tests.length > 0 && (
                <div className="p-4 sm:p-6">
                  <h2 className="text-xs font-bold uppercase tracking-[0.06em] text-ink-muted mb-2.5 flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-clinical-teal" />
                    <span>{t(lang, "recentTestLabel")}</span>
                  </h2>
                  <ul className="space-y-1.5 text-xs font-medium text-ink-secondary">
                    {briefing.recent_tests.map((test, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-clinical-teal font-bold">•</span>
                        <span>{test}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {briefing.memory_highlights.length > 0 && (
                <div
                  className={`p-4 sm:p-6 ${
                    briefing.recent_tests.length === 0 ? "sm:col-span-2" : ""
                  }`}
                >
                  <h2 className="text-xs font-bold uppercase tracking-[0.06em] text-ink-muted mb-2.5 flex items-center gap-1.5">
                    <Brain className="w-3.5 h-3.5 text-clinical-teal" />
                    <span>{t(lang, "recalledMemoryNotes")}</span>
                  </h2>
                  <ul className="space-y-1.5 text-xs text-ink-secondary">
                    {briefing.memory_highlights.map((note, idx) => (
                      <li key={idx} className="flex items-start gap-2 min-w-0">
                        <span className="text-clinical-teal font-bold shrink-0">•</span>
                        <span className="break-words [overflow-wrap:anywhere]">{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {nonClashAlerts.length > 0 && (
            <div className="px-4 sm:px-6 pb-4 pt-2 border-t border-border bg-surface space-y-2">
              {nonClashAlerts.map((alert, idx) => (
                <div key={idx} className="cb-status-info p-3 flex items-start gap-2 text-xs">
                  <Info className="w-4 h-4 text-info-accent shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">{alert.title}</p>
                    <p className="mt-0.5">{alert.message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="px-4 sm:px-6 py-3 bg-surface-subtle border-t border-border text-center">
            <p className="text-[11px] text-ink-muted">
              CareBridge organizes patient-verified history for clinician review and does not generate diagnoses or prescriptions.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
