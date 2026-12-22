"use client";

import React from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ExternalLink,
  Repeat,
  Trash2,
} from "lucide-react";
import { AlertsMemoryRowsSkeleton, AlertsSafetySkeleton } from "./Skeleton";
import { t } from "@/lib/i18n";
import { Language, MemoryEntry, SafetyAlert } from "@/types/carebridge";

interface AlertsMemoryPanelProps {
  lang: Language;
  memoryItems: MemoryEntry[];
  memoryError?: string | null;
  memoryLoading?: boolean;
  safetyAlerts: SafetyAlert[];
  safetyLoading?: boolean;
  onOpenMemoryView: () => void;
  onForgetHistory: () => void;
}

export function AlertsMemoryPanel({
  lang,
  memoryItems,
  memoryError,
  memoryLoading = false,
  safetyAlerts,
  safetyLoading = false,
  onOpenMemoryView,
  onForgetHistory,
}: AlertsMemoryPanelProps) {
  const allergyAlerts = safetyAlerts.filter((a) => a.alert_type === "allergy_clash");
  const repeatTestAlerts = safetyAlerts.filter((a) => a.alert_type === "repeat_test");

  return (
    <aside className="bg-surface rounded-card border border-border p-4 flex flex-col justify-between h-full min-w-0">
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-5 h-5 text-clinical-teal shrink-0" />
            <h3 className="cb-title-card truncate">
              {t(lang, "alertsAndMemory")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onOpenMemoryView}
            className="cb-interactive min-h-[40px] sm:min-h-[36px] xl:min-h-0 px-2 py-1 text-xs font-semibold text-clinical-blue hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer rounded-sm"
          >
            <span>Open</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Critical Allergy Clash Warnings */}
          {allergyAlerts.map((alert, idx) => (
            <div
              key={`allergy-${idx}`}
              role="alert"
              className="cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent p-3.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-allergy-accent cb-alert-icon-pulse shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="cb-badge px-1.5 py-0.5 bg-allergy-accent text-white uppercase tracking-[0.06em] shadow-xs">
                      Clash
                    </span>
                    {alert.item && (
                      <span className="cb-badge px-2 py-0.5 bg-allergy-pill border border-allergy-border text-allergy-text break-words">
                        {alert.item}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-allergy-text leading-snug break-words">
                    {alert.title}
                  </p>
                  <p className="text-xs text-allergy-strong leading-relaxed break-words [overflow-wrap:anywhere]">
                    {alert.message}
                  </p>
                </div>
              </div>
            </div>
          ))}

          {/* Clinical 30-day Repeat-Test Notice (distinct amber caution severity tag) */}
          {repeatTestAlerts.map((alert, idx) => (
            <div
              key={`repeat-${idx}`}
              className="cb-status-caution cb-alert-enter border-l-4 border-l-caution-accent p-3.5"
            >
              <div className="flex items-start gap-2.5">
                <Repeat className="w-4 h-4 text-caution-accent shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="cb-badge px-1.5 py-0.5 bg-caution-badge text-white uppercase tracking-[0.06em] shadow-xs">
                    30-day Repeat Test
                  </span>
                  <p className="text-sm font-bold text-caution-text break-words">{alert.title}</p>
                  <p className="text-xs text-caution-text mt-1 leading-relaxed break-words [overflow-wrap:anywhere]">
                    {alert.message}
                  </p>
                </div>
              </div>
            </div>
          ))}

          {safetyLoading ? (
            <AlertsSafetySkeleton />
          ) : (
            safetyAlerts.length === 0 && (
              <div className="cb-card-subtle p-3 text-xs text-ink-muted">
                {t(lang, "noSafetyAlerts")}
              </div>
            )
          )}

          {/* Verified / Patient-Confirmed Memory List */}
          <div className="pt-1">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-sm font-bold text-ink min-w-0 break-words">
                {t(lang, "whatWeRemember")}
              </p>
              <button
                type="button"
                onClick={onOpenMemoryView}
                className="cb-interactive min-h-[40px] sm:min-h-[36px] xl:min-h-0 px-1.5 py-1 text-xs font-semibold text-clinical-blue hover:underline shrink-0 cursor-pointer rounded-sm"
              >
                View all
              </button>
            </div>

            {memoryLoading && memoryItems.length === 0 ? (
              <AlertsMemoryRowsSkeleton count={4} />
            ) : memoryError ? (
              <p className="cb-status-allergy p-2.5 text-xs font-medium break-words">
                {memoryError}
              </p>
            ) : memoryItems.length === 0 ? (
              <p className="text-xs text-ink-muted italic">{t(lang, "noMemoriesYet")}</p>
            ) : (
              <ul className="space-y-2.5">
                {memoryItems.slice(0, 4).map((item) => (
                  <li
                    key={item.memory_id}
                    className="flex items-start gap-2 text-xs font-medium text-ink-secondary min-w-0"
                  >
                    <CheckCircle2 className="w-4 h-4 text-verified-accent shrink-0 mt-0.5" />
                    <span className="line-clamp-3 break-words [overflow-wrap:anywhere] min-w-0">
                      {item.summary}
                    </span>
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
        className="cb-interactive mt-5 w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-control border border-border-strong bg-surface-subtle hover:bg-allergy-bg hover:border-allergy-border text-allergy-text text-xs font-semibold cursor-pointer"
      >
        <Trash2 className="w-4 h-4 shrink-0" />
        <span>{t(lang, "forgetMyHistory")}</span>
      </button>
    </aside>
  );
}
