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

export function MemoryView({
  lang,
  onBack,
  onClearMemoryOnly,
  onForgetMeCompletely,
}: MemoryViewProps) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MemoryEntry[]>([]);
  const [provider, setProvider] = useState("geniffy");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMemories = async (searchQuery?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMemory(searchQuery);
      setItems(res.items);
      setProvider(res.provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Geniffy memory.");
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
    <div className="max-w-3xl mx-auto space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1a56db] hover:text-[#1545b5] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t(lang, "backToDashboard")}</span>
      </button>

      <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_6px_24px_rgba(16,38,78,0.05)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#16243d] flex items-center gap-2">
              <Brain className="w-6 h-6 text-[#1a56db]" />
              <span>{t(lang, "whatDoYouRememberTitle")}</span>
            </h1>
            <p className="text-sm text-[#5a6b84] mt-0.5">
              {t(lang, "whatDoYouRememberSub")} ({provider})
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadMemories(query)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-xl border border-[#d5e1f2] text-xs font-semibold text-[#16243d] hover:bg-[#f4f7fc] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, "searchMemoryPlaceholder")}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] text-white text-sm font-semibold cursor-pointer"
          >
            {t(lang, "searchButton")}
          </button>
        </form>

        {error && (
          <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-4 flex items-start gap-2.5 text-xs text-[#991b1b]">
            <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Geniffy Memory Error</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {!error && !loading && items.length === 0 && (
          <div className="rounded-xl bg-[#f8fbff] border border-[#e3ebf6] p-6 text-center text-sm text-[#5a6b84]">
            {t(lang, "noMemoriesYet")}
          </div>
        )}

        {items.length > 0 && (
          <ul className="space-y-2.5">
            {items.map((item) => (
              <li
                key={item.memory_id}
                className="rounded-xl border border-[#e3ebf6] bg-[#f8fbff] p-3.5 flex items-start gap-3"
              >
                <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#16243d]">{item.summary}</p>
                  <p className="text-[11px] text-[#64748b] mt-1">
                    {item.category}
                    {item.source ? ` • ${item.source}` : ""}
                    {item.recorded_at ? ` • ${item.recorded_at}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="pt-3 border-t border-[#edf2fa] flex flex-col sm:flex-row gap-3 justify-end">
          <button
            type="button"
            onClick={onClearMemoryOnly}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#fecaca] bg-white hover:bg-[#fef2f2] text-[#dc2626] text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t(lang, "forgetMyHistory")}</span>
          </button>
          <button
            type="button"
            onClick={onForgetMeCompletely}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t(lang, "forgetMe")} (Delete Account & All Data)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
