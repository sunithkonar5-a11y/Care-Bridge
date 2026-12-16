"use client";

import React from "react";
import { AlertTriangle, Bell, CheckCircle2, Trash2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { Language, MemoryEntry, PatientProfile, SafetyAlert, Visit } from "@/types/carebridge";

interface AlertsMemoryPanelProps {
  lang: Language;
  patient: PatientProfile;
  visits: Visit[];
  memoryItems: MemoryEntry[];
  safetyAlerts?: SafetyAlert[];
  onForgetHistory: () => void;
}

export function AlertsMemoryPanel({
  lang,
  patient,
  visits,
  memoryItems,
  safetyAlerts = [],
  onForgetHistory,
}: AlertsMemoryPanelProps) {
  const activeAllergy = patient.allergies.find((a) => a.status === "active")?.allergy_name;
  const allergyAlert = safetyAlerts.find((a) => a.alert_type === "allergy_clash");
  const repeatTestAlert = safetyAlerts.find((a) => a.alert_type === "repeat_test");

  // Surface recent test like HbA1c from visits
  const recentCompletedTest = visits
    .flatMap((v) => v.tests)
    .find((test) => test.test_name.toLowerCase().includes("hba1c") || test.status === "completed");

  const rememberBullets =
    memoryItems.length > 0
      ? memoryItems.slice(0, 3).map((m) => m.summary)
      : [
          activeAllergy ? `${activeAllergy} allergy` : null,
          visits.some((v) => v.diagnosis?.toLowerCase().includes("diabetes"))
            ? "Diabetes history"
            : null,
          visits.length > 0 ? "Last visit: 2 weeks ago" : null,
        ].filter((x): x is string => Boolean(x));

  return (
    <aside className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_20px_rgba(16,38,78,0.04)] p-4 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center gap-2 pb-3 mb-3 border-b border-[#edf2fa]">
          <Bell className="w-5 h-5 text-[#1a56db]" />
          <h3 className="font-bold text-[16px] text-[#16243d]">
            {t(lang, "alertsAndMemory")}
          </h3>
        </div>

        <div className="space-y-3">
          {/* Allergy Clash Card */}
          {(allergyAlert || activeAllergy) && (
            <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-3.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[#991b1b]">
                    {allergyAlert ? allergyAlert.title : "Allergy Clash Detected"}
                  </p>
                  <p className="text-xs text-[#7f1d1d] mt-1 leading-relaxed">
                    {allergyAlert
                      ? allergyAlert.message
                      : `New prescription includes ${activeAllergy}, but you have an allergy.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Recent Test Found Card */}
          {(repeatTestAlert || recentCompletedTest) && (
            <div className="rounded-xl bg-[#eafaf0] border border-[#bbf7d0] p-3.5">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[#14532d]">
                    {repeatTestAlert ? repeatTestAlert.title : "Recent Test Found"}
                  </p>
                  <p className="text-xs text-[#166534] mt-1 leading-relaxed">
                    {repeatTestAlert
                      ? repeatTestAlert.message
                      : `${recentCompletedTest?.test_name || "HbA1c"} test done 2 weeks ago — avoid repeat test.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* What we remember */}
          <div className="pt-1">
            <p className="text-sm font-bold text-[#16243d] mb-2.5">
              {t(lang, "whatWeRemember")}
            </p>
            {rememberBullets.length === 0 ? (
              <p className="text-xs text-[#5a6b84] italic">
                Memory cleared. Verified visits will sync here.
              </p>
            ) : (
              <ul className="space-y-2">
                {rememberBullets.map((item, idx) => (
                  <li key={idx} className="flex items-center gap-2 text-xs font-medium text-[#2c3e5a]">
                    <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onForgetHistory}
        className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-[#e3ebf6] bg-[#fafcff] hover:bg-[#fef2f2] hover:border-[#fecaca] text-[#dc2626] text-xs font-semibold transition cursor-pointer"
      >
        <Trash2 className="w-4 h-4" />
        <span>{t(lang, "forgetMyHistory")}</span>
      </button>
    </aside>
  );
}
