"use client";

import React from "react";
import { AlertTriangle, Bell, CheckCircle2, ExternalLink, Trash2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { Language, MemoryEntry, SafetyAlert } from "@/types/carebridge";

interface AlertsMemoryPanelProps {
  lang: Language;
  memoryItems: MemoryEntry[];
  memoryError?: string | null;
  safetyAlerts: SafetyAlert[];
  onOpenMemoryView: () => void;
  onForgetHistory: () => void;
}

export function AlertsMemoryPanel({
  lang,
  memoryItems,
  memoryError,
  safetyAlerts,
  onOpenMemoryView,
  onForgetHistory,
}: AlertsMemoryPanelProps) {
  const allergyAlerts = safetyAlerts.filter((a) => a.alert_type === "allergy_clash");
  const repeatTestAlerts = safetyAlerts.filter((a) => a.alert_type === "repeat_test");

  return (
    <aside className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_20px_rgba(16,38,78,0.04)] p-4 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#edf2fa]">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#1a56db]" />
            <h3 className="font-bold text-[16px] text-[#16243d]">
              {t(lang, "alertsAndMemory")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onOpenMemoryView}
            className="text-[11px] font-semibold text-[#1a56db] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Real Rule-Based Allergy Clash Alerts */}
          {allergyAlerts.map((alert, idx) => (
            <div
              key={`allergy-${idx}`}
              className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-3.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[#991b1b]">{alert.title}</p>
                  <p className="text-xs text-[#7f1d1d] mt-1 leading-relaxed">
                    {alert.message}
                  </p>
                </div>
              </div>
            </div>
          ))}

          {/* Real Rule-Based Recent Test Alerts */}
          {repeatTestAlerts.map((alert, idx) => (
            <div
              key={`repeat-${idx}`}
              className="rounded-xl bg-[#eafaf0] border border-[#bbf7d0] p-3.5"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[#14532d]">{alert.title}</p>
                  <p className="text-xs text-[#166534] mt-1 leading-relaxed">
                    {alert.message}
                  </p>
                </div>
              </div>
            </div>
          ))}

          {safetyAlerts.length === 0 && (
            <div className="rounded-xl bg-[#f8fbff] border border-[#e3ebf6] p-3 text-xs text-[#5a6b84]">
              {t(lang, "noSafetyAlerts")}
            </div>
          )}

          {/* What do you remember? (Real Geniffy memory list) */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-bold text-[#16243d]">
                {t(lang, "whatWeRemember")}
              </p>
              <button
                type="button"
                onClick={onOpenMemoryView}
                className="text-[11px] font-semibold text-[#1a56db] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>

            {memoryError ? (
              <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-lg p-2.5">
                {memoryError}
              </p>
            ) : memoryItems.length === 0 ? (
              <p className="text-xs text-[#5a6b84] italic">{t(lang, "noMemoriesYet")}</p>
            ) : (
              <ul className="space-y-2">
                {memoryItems.slice(0, 4).map((item) => (
                  <li
                    key={item.memory_id}
                    className="flex items-start gap-2 text-xs font-medium text-[#2c3e5a]"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0 mt-0.5" />
                    <span className="line-clamp-2">{item.summary}</span>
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
