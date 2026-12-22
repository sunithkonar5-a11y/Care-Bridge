"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FlaskConical,
  Mic,
  Pill,
  Plus,
  Printer,
  Repeat,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { BriefingProseSkeleton, Skeleton } from "./Skeleton";
import { t } from "@/lib/i18n";
import { fetchDoctorBriefing } from "@/services/api";
import { DoctorBriefing, Language, PatientProfile, Visit } from "@/types/carebridge";

interface DashboardViewProps {
  lang: Language;
  patient: PatientProfile;
  visits: Visit[];
  alertCount: number;
  memoryLoading?: boolean;
  safetyLoading?: boolean;
  onGetBriefing: () => void;
  onAddVisit: () => void;
  onOpenAlerts: () => void;
  onOpenVoiceAssistant?: () => void;
}

function relativeTimeLabel(dateStr?: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  const diffDays = Math.round((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "1 day ago";
  if (diffDays >= 10 && diffDays <= 18) return "2 weeks ago";
  if (diffDays < 30) return `${diffDays} days ago`;
  const months = Math.max(1, Math.round(diffDays / 30));
  return months === 1 ? "1 month ago" : `${months} months ago`;
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T00:00:00`).getTime();
  const b = new Date(`${dateB}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
  return Math.abs(a - b) / (1000 * 60 * 60 * 24);
}

export function DashboardView({
  lang,
  patient,
  visits,
  alertCount,
  memoryLoading = false,
  safetyLoading = false,
  onGetBriefing,
  onAddVisit,
  onOpenAlerts,
  onOpenVoiceAssistant,
}: DashboardViewProps) {
  const [heroBriefing, setHeroBriefing] = useState<DoctorBriefing | null>(null);
  const [heroLoading, setHeroLoading] = useState(true);
  const [expandedVisitId, setExpandedVisitId] = useState<number | null>(
    visits[0]?.visit_id ?? null
  );

  useEffect(() => {
    let active = true;
    setHeroLoading(true);
    fetchDoctorBriefing()
      .then((res) => {
        if (active) setHeroBriefing(res);
      })
      .catch(() => {
        if (active) setHeroBriefing(null);
      })
      .finally(() => {
        if (active) setHeroLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visits.length, patient.allergies.length]);

  useEffect(() => {
    if (visits.length > 0 && expandedVisitId === null) {
      setExpandedVisitId(visits[0].visit_id);
    }
  }, [visits, expandedVisitId]);

  const latestVisit = visits[0];
  const activeAllergies = patient.allergies.filter((a) => a.status === "active");
  const activeAllergyTerms = activeAllergies
    .map((a) => a.allergy_name.trim().toLowerCase())
    .filter(Boolean);

  const uniqueHospitalsCount = new Set(
    visits.map((v) => v.hospital_name.trim().toLowerCase()).filter(Boolean)
  ).size;

  const recentTest =
    visits
      .flatMap((v) => v.tests.map((test) => ({ ...test, visitDate: v.visit_date })))
      .find((test) => test.test_name.toLowerCase().includes("hba1c")) ||
    visits.flatMap((v) => v.tests.map((test) => ({ ...test, visitDate: v.visit_date })))[0];

  // Collect latest unique medicines with dosages
  const medMap = new Map<string, string | null | undefined>();
  for (const v of visits) {
    for (const m of v.medicines) {
      if (m.medicine_name && !medMap.has(m.medicine_name)) {
        medMap.set(m.medicine_name, m.dosage);
      }
    }
  }
  const medEntries = Array.from(medMap.entries()).slice(0, 4);

  const heroAllergyNames =
    heroBriefing?.active_allergies && heroBriefing.active_allergies.length > 0
      ? heroBriefing.active_allergies
      : activeAllergies.map((a) => a.allergy_name);

  const fallbackSummary =
    visits.length > 0
      ? `${patient.name}${patient.age ? ` (${patient.age}y)` : ""} has ${visits.length} recorded visit${visits.length === 1 ? "" : "s"} across ${uniqueHospitalsCount || 1} hospital${uniqueHospitalsCount === 1 ? "" : "s"}. Latest visit: ${latestVisit.hospital_name} on ${latestVisit.visit_date}${latestVisit.diagnosis ? ` for ${latestVisit.diagnosis}` : ""}.${medEntries.length > 0 ? ` Active medications: ${medEntries.map(([n, d]) => (d ? `${n} ${d}` : n)).join(", ")}.` : ""}`
      : `${patient.name} has no recorded hospital visits yet. Add a visit or upload a prescription to generate a 30-second doctor briefing.`;

  const briefingText = heroBriefing?.summary_text || fallbackSummary;
  const wordCount = briefingText.trim().split(/\s+/).filter(Boolean).length;

  const handleExportTxt = () => {
    const lines = [
      `CAREBRIDGE — 30-SECOND DOCTOR BRIEFING`,
      `Patient: ${patient.name}${patient.age ? ` (${patient.age} ${t(lang, "yearsOld")})` : ""} | ID: ${patient.patient_code}`,
      `Active Allergies: ${heroAllergyNames.length > 0 ? heroAllergyNames.join(", ") : "None recorded"}`,
      heroBriefing?.allergy_alert_banner ? `CRITICAL ALLERGY CLASH: ${heroBriefing.allergy_alert_banner}` : "",
      ``,
      briefingText,
    ]
      .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
      .join("\n");

    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CareBridge-Briefing-${patient.patient_code}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getVisitFlags = (visit: Visit) => {
    const clashingMeds = visit.medicines
      .map((m) => m.medicine_name)
      .filter((medName) => {
        const lower = medName.toLowerCase();
        return activeAllergyTerms.some(
          (alg) => lower.includes(alg) || alg.includes(lower)
        );
      });

    const repeatTests = visit.tests
      .map((test) => test.test_name)
      .filter((testName) => {
        const lower = testName.trim().toLowerCase();
        if (!lower) return false;
        return visits.some(
          (other) =>
            other.visit_id !== visit.visit_id &&
            daysBetween(visit.visit_date, other.visit_date) <= 30 &&
            other.tests.some((ot) => ot.test_name.trim().toLowerCase() === lower)
        );
      });

    return { clashingMeds, repeatTests };
  };

  return (
    <div className="space-y-6">
      {/* Unmistakable High-Contrast Allergy Clash Banner (Pinned at Top when triggered) */}
      {(heroBriefing?.allergy_alert_banner || alertCount > 0) && (
        <div
          role="alert"
          className="cb-alert-enter rounded-card border-2 border-allergy-accent bg-allergy-bg px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-card"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-allergy-accent text-white ring-2 ring-allergy-pill shadow-xs flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <AlertTriangle className="w-4 h-4 cb-alert-icon-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="cb-badge px-2 py-0.5 bg-allergy-accent text-white uppercase tracking-[0.06em] shadow-xs">
                  {t(lang, "allergyAlert")}
                </span>
                {alertCount > 0 && (
                  <span className="cb-data text-xs font-bold text-allergy-text">
                    {alertCount} {t(lang, "activeAlerts")}
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-allergy-strong mt-1 break-words leading-snug">
                {heroBriefing?.allergy_alert_banner ||
                  "Medication clashes with a recorded patient allergy. Review before prescribing."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAlerts}
            className="cb-interactive self-start sm:self-center inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-control bg-surface border border-allergy-border text-xs font-bold text-allergy-text hover:bg-allergy-pill hover:border-allergy-accent/60 shadow-xs cursor-pointer shrink-0 no-print"
          >
            <span>{t(lang, "alertsAndMemory")}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Editorial Patient Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 no-print">
        <div>
          <p className="text-xs font-semibold text-clinical-teal mb-1">
            {t(lang, "dataSecureBadge")}
          </p>
          <h1 className="cb-title-page">
            {t(lang, "hello")} {patient.name}
          </h1>
          <p className="text-sm text-ink-muted mt-0.5">{t(lang, "healthSummarySub")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenVoiceAssistant && (
            <button
              type="button"
              onClick={onOpenVoiceAssistant}
              className="cb-btn-soft min-h-[40px] px-4 py-2 text-xs sm:text-sm border border-clinical-teal-border bg-clinical-teal-soft text-clinical-teal hover:bg-clinical-teal-soft/80"
            >
              <Mic className="w-4 h-4" />
              <span>{t(lang, "voiceAssistantOpenBtn")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddVisit}
            className="cb-btn-primary min-h-[40px] px-4 py-2 text-xs sm:text-sm shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, "sideAddVisit")}</span>
          </button>
        </div>
      </div>

      {/* PINNED SHEET 1: 30-Second Doctor Briefing (One Medical + Linear Elevated Sheet) */}
      <section
        aria-label={t(lang, "doctorBriefingTitle")}
        className="cb-card overflow-hidden"
      >
        {/* Sheet Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-border bg-gradient-to-b from-surface to-surface-subtle/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-control bg-ink text-white shadow-xs ring-1 ring-ink/10 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-clinical-teal-border" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-ink tracking-tight">
                  {t(lang, "doctorBriefingTitle")}
                </h2>
                <span className="cb-data cb-badge px-2 py-0.5 bg-surface-subtle border border-border text-ink-muted">
                  30s · {wordCount}w
                </span>
              </div>
              <p className="cb-data text-xs text-ink-muted mt-0.5 break-words">
                {patient.name}
                {patient.age ? ` · ${patient.age} ${t(lang, "yearsOld")}` : ""} · ID:{" "}
                {patient.patient_code}
                {patient.blood_group ? ` · ${patient.blood_group}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="cb-btn-secondary min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleExportTxt}
              className="cb-btn-secondary min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .txt</span>
            </button>
            <button
              type="button"
              onClick={onGetBriefing}
              className="cb-btn-soft min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs border border-clinical-blue-border/70"
            >
              <span>{t(lang, "getBriefing")}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Prominent Allergy Strip */}
        <div className="px-4 sm:px-6 py-3 bg-surface-subtle border-b border-border flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted mr-1">
            {t(lang, "allergyLabel")}:
          </span>
          {heroAllergyNames.length > 0 ? (
            heroAllergyNames.map((allergy) => (
              <span
                key={allergy}
                className="cb-badge px-2.5 py-1 bg-allergy-pill border border-allergy-border text-allergy-text text-xs"
              >
                <AlertTriangle className="w-3 h-3 text-allergy-accent shrink-0" />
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

        {/* <100-Word Clinical Briefing Prose */}
        <div className="px-4 sm:px-6 py-5 border-b border-border">
          {heroLoading && !heroBriefing ? (
            <BriefingProseSkeleton />
          ) : (
            <p className="max-w-[68ch] text-[15px] sm:text-base text-ink leading-[1.68] font-medium">
              {briefingText}
            </p>
          )}
        </div>

        {/* Editorial Clinical Metadata Footer (Flat hairline columns, zero nested cards) */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border bg-surface-subtle/40">
          {/* Active Medicines */}
          <div className="px-4 sm:px-6 py-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted flex items-center gap-1.5 mb-2">
              <Pill className="w-3.5 h-3.5 text-verified-accent" />
              <span>{t(lang, "currentMedicinesLabel")}</span>
            </p>
            {medEntries.length > 0 ? (
              <ul className="space-y-1.5 text-xs">
                {medEntries.map(([medName, dosage]) => (
                  <li key={medName} className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-ink truncate">{medName}</span>
                    {dosage && (
                      <span className="cb-data text-[11px] text-ink-muted shrink-0">
                        {dosage}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-muted">None recorded</p>
            )}
          </div>

          {/* Recent Test */}
          <div className="px-4 sm:px-6 py-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted flex items-center gap-1.5 mb-2">
              <FlaskConical className="w-3.5 h-3.5 text-clinical-teal" />
              <span>{t(lang, "recentTestLabel")}</span>
            </p>
            {recentTest ? (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-ink">
                  {recentTest.test_name}
                  {recentTest.result ? (
                    <span className="cb-data text-clinical-teal-ink ml-1.5">
                      {recentTest.result}
                    </span>
                  ) : null}
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="cb-data text-[11px] text-ink-muted">
                    {recentTest.visitDate} ({relativeTimeLabel(recentTest.visitDate)})
                  </span>
                  <span
                    className={`cb-badge px-1.5 py-0.5 uppercase border ${
                      recentTest.status === "completed"
                        ? "bg-verified-bg border-verified-border text-verified-text"
                        : "bg-caution-bg border-caution-border text-caution-text"
                    }`}
                  >
                    {recentTest.status}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-ink-muted">None recorded</p>
            )}
          </div>

          {/* Follow-up & Continuity */}
          <div className="px-4 sm:px-6 py-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted flex items-center gap-1.5 mb-2">
              <Clock className="w-3.5 h-3.5 text-clinical-blue" />
              <span>{t(lang, "nextFollowUp")}</span>
            </p>
            <p className="cb-data text-sm font-bold text-ink">
              {patient.next_follow_up_note || "in 1 month"}
            </p>
            <p className="cb-data text-[11px] text-ink-muted mt-1 flex items-center gap-2 flex-wrap">
              <span>
                {visits.length} {t(lang, "navVisits")} · {uniqueHospitalsCount || 0}{" "}
                {t(lang, "navHospitals")}
              </span>
              {memoryLoading && (
                <Skeleton className="h-3.5 w-16 rounded-badge inline-block" />
              )}
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 2: Clean Chronological Hospital Timeline (Expand on click) */}
      <section aria-label={t(lang, "visitHistoryTitle")} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="cb-title-section">{t(lang, "visitHistoryTitle")}</h2>
            <p className="cb-caption">{t(lang, "visitHistorySub")}</p>
          </div>
          <div className="flex items-center gap-2 text-[11px] flex-wrap">
            {safetyLoading && (
              <Skeleton className="h-5 w-24 rounded-badge" />
            )}
            <span className="cb-badge px-2 py-0.5 bg-allergy-pill border border-allergy-border text-allergy-text">
              <AlertTriangle className="w-3 h-3 text-allergy-accent" />
              <span>Allergy Clash</span>
            </span>
            <span className="cb-badge px-2 py-0.5 bg-caution-bg border border-caution-border text-caution-text">
              <Repeat className="w-3 h-3 text-caution-accent" />
              <span>30-day Repeat Test</span>
            </span>
          </div>
        </div>

        {visits.length === 0 ? (
          <div className="cb-card p-8 text-center">
            <p className="text-sm text-ink-muted">No hospital visits recorded yet.</p>
            <button
              type="button"
              onClick={onAddVisit}
              className="cb-btn-soft mt-3 px-4 py-2 text-xs"
            >
              {t(lang, "addNewVisit")}
            </button>
          </div>
        ) : (
          <div className="cb-card divide-y divide-border overflow-hidden">
            {visits.map((visit, idx) => {
              const isExpanded = expandedVisitId === visit.visit_id;
              const { clashingMeds, repeatTests } = getVisitFlags(visit);
              const prevVisit = visits[idx + 1];
              const switchedHospital =
                prevVisit &&
                prevVisit.hospital_name.trim().toLowerCase() !==
                  visit.hospital_name.trim().toLowerCase();

              return (
                <div key={visit.visit_id} className="bg-surface">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedVisitId((cur) =>
                        cur === visit.visit_id ? null : visit.visit_id
                      )
                    }
                    aria-expanded={isExpanded}
                    className="w-full text-left px-4 sm:px-6 py-4 hover:bg-surface-subtle/75 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-clinical-blue"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="cb-data cb-badge px-2 py-0.5 bg-surface-subtle border border-border-strong text-ink">
                            {visit.visit_date}
                          </span>
                          <span className="cb-badge px-2 py-0.5 bg-clinical-blue-soft border border-clinical-blue-border text-clinical-blue">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span>{visit.hospital_name}</span>
                          </span>
                          {switchedHospital && (
                            <span className="cb-badge px-2 py-0.5 bg-clinical-teal-soft border border-clinical-teal-border text-clinical-teal-ink">
                              Cross-Hospital Transfer
                            </span>
                          )}
                          {clashingMeds.length > 0 && (
                            <span className="cb-badge px-2 py-0.5 bg-allergy-pill border border-allergy-border text-allergy-text">
                              <AlertTriangle className="w-3 h-3 text-allergy-accent shrink-0" />
                              <span>Allergy Clash</span>
                            </span>
                          )}
                          {repeatTests.length > 0 && (
                            <span className="cb-badge px-2 py-0.5 bg-caution-bg border border-caution-border text-caution-text">
                              <Repeat className="w-3 h-3 text-caution-accent shrink-0" />
                              <span>30-day Repeat Test</span>
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-semibold text-ink flex flex-wrap items-start sm:items-center gap-x-1.5 gap-y-0.5">
                          <Stethoscope className="w-3.5 h-3.5 text-clinical-teal shrink-0 mt-1 sm:mt-0" />
                          <span className="break-words">
                            {visit.diagnosis || "General Consultation"}
                          </span>
                          {visit.doctor_name && (
                            <span className="text-xs font-normal text-ink-muted">
                              · {visit.doctor_name}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-xs text-ink-muted">
                        <span className="cb-data">
                          {visit.medicines.length} Rx · {visit.tests.length} Tests
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-ink-secondary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-ink-secondary" />
                        )}
                      </div>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="cb-alert-enter px-4 sm:px-6 pb-5 pt-3 bg-surface-subtle/45 border-t border-border grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted mb-2 flex items-center gap-1.5">
                          <Pill className="w-3.5 h-3.5 text-verified-accent" />
                          <span>Prescribed Medicines</span>
                        </p>
                        {visit.medicines.length === 0 ? (
                          <p className="cb-caption">No medicines recorded.</p>
                        ) : (
                          <ul className="divide-y divide-border border border-border rounded-control bg-surface">
                            {visit.medicines.map((m, i) => {
                              const isClash = clashingMeds.includes(m.medicine_name);
                              return (
                                <li
                                  key={i}
                                  className={`px-3 py-2 text-xs flex flex-wrap items-baseline justify-between gap-2 ${
                                    isClash ? "bg-allergy-bg/70" : ""
                                  }`}
                                >
                                  <span
                                    className={`font-semibold ${
                                      isClash ? "text-allergy-text" : "text-ink"
                                    }`}
                                  >
                                    {m.medicine_name}
                                  </span>
                                  <span className="cb-data text-[11px] text-ink-muted">
                                    {[m.dosage, m.frequency, m.duration]
                                      .filter(Boolean)
                                      .join(" · ") || "As directed"}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>

                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted mb-2 flex items-center gap-1.5">
                          <FlaskConical className="w-3.5 h-3.5 text-clinical-teal" />
                          <span>Diagnostics &amp; Notes</span>
                        </p>
                        {visit.tests.length === 0 && !visit.notes ? (
                          <p className="cb-caption">No tests or notes recorded.</p>
                        ) : (
                          <div className="space-y-2">
                            {visit.tests.length > 0 && (
                              <ul className="divide-y divide-border border border-border rounded-control bg-surface">
                                {visit.tests.map((test, i) => (
                                  <li
                                    key={i}
                                    className="px-3 py-2 text-xs flex items-center justify-between gap-2"
                                  >
                                    <span className="font-semibold text-ink">
                                      {test.test_name}
                                      {test.result ? (
                                        <span className="cb-data text-ink-muted ml-1.5">
                                          {test.result}
                                        </span>
                                      ) : null}
                                    </span>
                                    <span
                                      className={`cb-badge px-2 py-0.5 uppercase border ${
                                        test.status === "completed"
                                          ? "bg-verified-bg border-verified-border text-verified-text"
                                          : test.status === "cancelled"
                                            ? "bg-allergy-bg border-allergy-border text-allergy-text"
                                            : "bg-caution-bg border-caution-border text-caution-text"
                                      }`}
                                    >
                                      {test.status}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                            {visit.notes && (
                              <p className="text-xs text-ink-secondary bg-surface border border-border rounded-control px-3 py-2">
                                {visit.notes}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
