"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { t } from "@/lib/i18n";
import { fetchMemory } from "@/services/api";
import { Language, MemoryEntry } from "@/types/carebridge";

interface MemoryViewProps {
  lang: Language;
  onBack: () => void;
  onClearMemoryOnly: () => Promise<void>;
  onForgetMeCompletely: () => Promise<void>;
}

function formatReadableDate(dateStr?: string | null): string {
  if (!dateStr) return "";
  const trimmed = dateStr.trim();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T00:00:00`
    : trimmed;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

export function MemoryView({
  lang,
  onBack,
  onClearMemoryOnly,
  onForgetMeCompletely,
}: MemoryViewProps) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MemoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMemories = async (searchQuery?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMemory(searchQuery);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load saved health memory.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMemories();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadMemories(query);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 min-w-0">
      <button
        type="button"
        onClick={onBack}
        className="cb-interactive inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] py-1 text-sm font-medium text-clinical-blue hover:text-clinical-blue-dark cursor-pointer rounded-sm"
      >
        <ArrowLeft className="w-4 h-4 shrink-0" />
        <span>{t(lang, "backToDashboard")}</span>
      </button>

      <div className="cb-card p-4 sm:p-7 space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="cb-title-page flex items-start sm:items-center gap-2">
              <Brain className="w-6 h-6 text-clinical-teal shrink-0 mt-0.5 sm:mt-0" />
              <span className="break-words">{t(lang, "whatDoYouRememberTitle")}</span>
            </h1>
            <p className="text-sm text-ink-muted mt-0.5 break-words">
              {t(lang, "whatDoYouRememberSub")}
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadMemories(query)}
            disabled={loading}
            className="cb-btn-secondary self-start min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-xs shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t(lang, "searchMemoryPlaceholder")}
              placeholder={t(lang, "searchMemoryPlaceholder")}
              className="cb-input pl-10 pr-4 py-2.5"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="cb-btn-primary min-h-[44px] sm:min-h-[40px] px-5 py-2.5 text-sm shrink-0"
          >
            {t(lang, "searchButton")}
          </button>
        </form>

        {error && (
          <div role="alert" className="cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent p-4 flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-allergy-accent cb-alert-icon-pulse shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">Memory Unavailable</p>
              <p className="mt-0.5 text-allergy-strong break-words">{error}</p>
            </div>
          </div>
        )}

        {loading && items.length === 0 && !error && (
          <div className="space-y-2.5 animate-pulse">
            <div className="h-14 rounded-control bg-surface-muted border border-border" />
            <div className="h-14 rounded-control bg-surface-muted border border-border" />
          </div>
        )}

        {!error && !loading && items.length === 0 && (
          <div className="cb-card-subtle p-6 text-center text-sm text-ink-muted">
            {t(lang, "noMemoriesYet")}
          </div>
        )}

        {items.length > 0 && (
          <ul className="divide-y divide-border border-t border-b border-border">
            {items.map((item) => (
              <li
                key={item.memory_id}
                className="py-3.5 px-1 flex items-start gap-3 min-w-0"
              >
                <CheckCircle2 className="w-4 h-4 text-verified-accent shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink break-words [overflow-wrap:anywhere]">
                    {item.summary}
                  </p>
                  <p className="cb-data text-[11px] text-ink-muted mt-1 break-words">
                    {item.category}
                    {item.source ? ` · ${item.source}` : ""}
                    {item.recorded_at ? ` · ${formatReadableDate(item.recorded_at)}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="pt-3 border-t border-border flex flex-col sm:flex-row gap-3 justify-end">
          <button
            type="button"
            onClick={onClearMemoryOnly}
            className="cb-interactive inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-control border border-allergy-border bg-surface hover:bg-allergy-bg text-allergy-text text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>{t(lang, "forgetMyHistory")}</span>
          </button>
          <button
            type="button"
            onClick={onForgetMeCompletely}
            className="cb-interactive inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-control bg-allergy-accent hover:bg-allergy-text text-white text-xs font-semibold cursor-pointer text-center"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>{t(lang, "forgetMe")} (Delete Account & All Data)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
