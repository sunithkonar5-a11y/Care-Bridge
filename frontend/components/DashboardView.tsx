"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Clock,
  Droplet,
  FlaskConical,
  Lightbulb,
  Pill,
  Plus,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { t } from "@/lib/i18n";
import { Language, PatientProfile, Visit } from "@/types/carebridge";

interface DashboardViewProps {
  lang: Language;
  patient: PatientProfile;
  visits: Visit[];
  alertCount: number;
  onGetBriefing: () => void;
  onAddVisit: () => void;
  onOpenAlerts: () => void;
}

function shortHospitalName(name: string): string {
  if (name.toLowerCase().includes("sskm")) return "SSKM";
  if (name.toLowerCase().includes("nrs")) return "NRS";
  return name.split(" ")[0];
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

export function DashboardView({
  lang,
  patient,
  visits,
  alertCount,
  onGetBriefing,
  onAddVisit,
  onOpenAlerts,
}: DashboardViewProps) {
  const latestVisit = visits[0];
  const activeAllergies = patient.allergies.filter((a) => a.status === "active");

  const recentTest = visits
    .flatMap((v) => v.tests.map((test) => ({ ...test, visitDate: v.visit_date })))
    .find((test) => test.test_name.toLowerCase().includes("hba1c")) ||
    visits.flatMap((v) => v.tests.map((test) => ({ ...test, visitDate: v.visit_date })))[0];

  // Collect ongoing/recent medicines (showing Metformin, Atorvastatin or latest recorded meds)
  const allMeds = Array.from(
    new Set(
      visits
        .flatMap((v) => v.medicines.map((m) => m.medicine_name))
        .filter(Boolean)
    )
  );
  const displayMeds =
    allMeds.includes("Metformin") && allMeds.includes("Atorvastatin")
      ? ["Metformin", "Atorvastatin"]
      : allMeds.slice(0, 3);

  return (
    <div className="space-y-5">
      {/* Greeting + Secure Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold text-[#16243d] tracking-tight">
            {t(lang, "hello")} {patient.name} 👋
          </h1>
          <p className="text-sm text-[#5a6b84] mt-0.5">{t(lang, "healthSummarySub")}</p>
        </div>

        <div className="inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-[#eafaf0] border border-[#bbf7d0]">
          <ShieldCheck className="w-5 h-5 text-[#16a34a] shrink-0" />
          <span className="text-xs font-semibold text-[#166534]">
            {t(lang, "dataSecureBadge")}
          </span>
        </div>
      </div>

      {/* 3 KPI Cards (matches desktop & mobile mockup grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
        {/* Total Visits */}
        <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_16px_rgba(16,38,78,0.03)] p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#eef4ff] flex items-center justify-center shrink-0">
            <Stethoscope className="w-6 h-6 text-[#1a56db]" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5a6b84]">{t(lang, "totalVisits")}</p>
            <p className="text-2xl font-bold text-[#16243d] leading-tight mt-0.5">
              {visits.length}
            </p>
          </div>
        </div>

        {/* Last Visit */}
        <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_16px_rgba(16,38,78,0.03)] p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#eef4ff] flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6 text-[#1a56db]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#5a6b84]">{t(lang, "lastVisit")}</p>
            <p className="text-base sm:text-lg font-bold text-[#16243d] leading-tight mt-0.5 truncate">
              {latestVisit ? relativeTimeLabel(latestVisit.visit_date) : "—"}
            </p>
            {latestVisit && (
              <p className="text-xs text-[#5a6b84] truncate">
                ({shortHospitalName(latestVisit.hospital_name)})
              </p>
            )}
          </div>
        </div>

        {/* Active Alerts */}
        <button
          type="button"
          onClick={onOpenAlerts}
          className="col-span-2 lg:col-span-1 text-left bg-white hover:border-[#fdba74] rounded-2xl border border-[#e3ebf6] shadow-[0_4px_16px_rgba(16,38,78,0.03)] p-4 flex items-center gap-3.5 transition cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-[#fff4ec] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6 text-[#ea580c]" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5a6b84]">{t(lang, "activeAlerts")}</p>
            <p className="text-2xl font-bold text-[#16243d] leading-tight mt-0.5">
              {alertCount}
            </p>
          </div>
        </button>
      </div>

      {/* Middle Section: Your Health at a Glance + Next Follow-up */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_16px_rgba(16,38,78,0.03)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[17px] font-bold text-[#16243d]">
              {t(lang, "healthAtGlance")}
            </h2>
            <button
              type="button"
              onClick={onAddVisit}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a56db] hover:text-[#1545b5] bg-[#eef4ff] px-3 py-1.5 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, "sideAddVisit")}</span>
            </button>
          </div>

          <div className="space-y-3.5">
            {/* Allergy Row */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
                <Droplet className="w-4 h-4 text-[#dc2626]" />
              </div>
              {activeAllergies.length > 0 ? (
                <span className="inline-flex items-center px-3 py-1 rounded-lg bg-[#fde8e8] text-[#991b1b] text-sm font-semibold">
                  {t(lang, "allergyLabel")}: {activeAllergies.map((a) => a.allergy_name).join(", ")}
                </span>
              ) : (
                <span className="text-sm text-[#5a6b84]">
                  {t(lang, "allergyLabel")}: {t(lang, "noAllergies")}
                </span>
              )}
            </div>

            {/* Recent Test Row */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#ecfeff] flex items-center justify-center shrink-0">
                <FlaskConical className="w-4 h-4 text-[#0891b2]" />
              </div>
              <p className="text-sm text-[#16243d]">
                <span className="font-semibold">{t(lang, "recentTestLabel")}:</span>{" "}
                {recentTest
                  ? `${recentTest.test_name} (${relativeTimeLabel(recentTest.visitDate)})`
                  : "None recorded"}
              </p>
            </div>

            {/* Current Medicines Row */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#eafaf0] flex items-center justify-center shrink-0">
                <Pill className="w-4 h-4 text-[#16a34a]" />
              </div>
              <p className="text-sm text-[#16243d]">
                <span className="font-semibold">{t(lang, "currentMedicinesLabel")}:</span>{" "}
                {displayMeds.length > 0 ? displayMeds.join(", ") : "None recorded"}
              </p>
            </div>
          </div>
        </div>

        {/* Next Follow-up Card (blue card matching desktop & mobile mockup) */}
        <div className="rounded-2xl bg-gradient-to-br from-[#e7f0ff] to-[#d9e7ff] border border-[#c8dcff] p-5 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-full bg-white/80 border border-[#bdd4ff] flex items-center justify-center mb-3 shadow-xs">
            <Clock className="w-6 h-6 text-[#1a56db]" />
          </div>
          <p className="text-sm font-semibold text-[#1e3a6e]">{t(lang, "nextFollowUp")}</p>
          <p className="text-xl font-bold text-[#16243d] mt-0.5">
            {patient.next_follow_up_note || "in 1 month"}
          </p>
          <p className="text-xs text-[#4a628a] mt-1">{t(lang, "asAdvised")}</p>
        </div>
      </div>

      {/* Bottom Doctor Briefing CTA Banner */}
      <div className="rounded-2xl bg-[#e7f0ff] border border-[#cce0ff] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/85 border border-[#c7dcff] flex items-center justify-center shrink-0">
            <Lightbulb className="w-5 h-5 text-[#1a56db]" />
          </div>
          <div>
            <p className="text-sm sm:text-base font-bold text-[#16243d]">
              {t(lang, "needSummaryTitle")}
            </p>
            <p className="text-xs sm:text-sm text-[#41577a] mt-0.5">
              {t(lang, "needSummarySub")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onGetBriefing}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] text-white text-sm font-semibold shadow-sm transition shrink-0 cursor-pointer"
        >
          <span>{t(lang, "getBriefing")}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
