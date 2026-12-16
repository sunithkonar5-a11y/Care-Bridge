"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Building2,
  FlaskConical,
  Pill,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { t } from "@/lib/i18n";
import { Language, Visit } from "@/types/carebridge";

interface VisitHistoryViewProps {
  lang: Language;
  visits: Visit[];
  onAddVisit: () => void;
  onDeleteVisit: (visitId: number) => Promise<void>;
}

const DOT_COLORS = ["bg-[#16a34a]", "bg-[#1a56db]", "bg-[#ea580c]", "bg-[#6366f1]"];

function formatTimelineDate(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return { month: "—", day: "—", year: "" };
  }
  return {
    month: d.toLocaleString("en-US", { month: "short" }).toUpperCase(),
    day: String(d.getDate()).padStart(2, "0"),
    year: String(d.getFullYear()),
  };
}

export function VisitHistoryView({
  lang,
  visits,
  onAddVisit,
  onDeleteVisit,
}: VisitHistoryViewProps) {
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleDelete = async (visitId: number) => {
    setDeletingId(visitId);
    try {
      await onDeleteVisit(visitId);
      setSelectedVisit(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#16243d]">
            {t(lang, "visitHistoryTitle")}
          </h1>
          <p className="text-sm text-[#5a6b84] mt-0.5">
            {t(lang, "visitHistorySub")}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddVisit}
          className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] text-white text-sm font-semibold shadow-xs transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, "sideAddVisit")}</span>
        </button>
      </div>

      {visits.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#e3ebf6] p-8 text-center">
          <p className="text-sm text-[#5a6b84]">No hospital visits recorded yet.</p>
          <button
            type="button"
            onClick={onAddVisit}
            className="mt-3 px-4 py-2 rounded-xl bg-[#eef4ff] text-[#1a56db] text-sm font-semibold cursor-pointer"
          >
            {t(lang, "addNewVisit")}
          </button>
        </div>
      ) : (
        <div className="relative space-y-4">
          {visits.map((visit, idx) => {
            const { month, day, year } = formatTimelineDate(visit.visit_date);
            const dotClass = DOT_COLORS[idx % DOT_COLORS.length];
            const medSummary = visit.medicines.map((m) => m.medicine_name).join(", ");
            const testSummary = visit.tests.map((test) => test.test_name).join(", ");

            return (
              <div key={visit.visit_id} className="flex items-stretch gap-3 sm:gap-5">
                {/* Date Badge Column */}
                <div className="w-12 sm:w-14 shrink-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] font-bold tracking-wide text-[#64748b]">
                    {month}
                  </span>
                  <span className="text-xl sm:text-2xl font-bold text-[#16243d] leading-none my-0.5">
                    {day}
                  </span>
                  <span className="text-[11px] font-medium text-[#7f90a8]">{year}</span>
                </div>

                {/* Vertical Timeline Line + Dot */}
                <div className="relative flex flex-col items-center justify-center">
                  {idx !== 0 && (
                    <div className="absolute top-0 bottom-1/2 w-0.5 bg-[#dce7f7]" />
                  )}
                  {idx !== visits.length - 1 && (
                    <div className="absolute top-1/2 bottom-0 w-0.5 bg-[#dce7f7]" />
                  )}
                  <span
                    className={`relative z-10 w-3.5 h-3.5 rounded-full ring-4 ring-[#f4f7fc] ${dotClass}`}
                  />
                </div>

                {/* Visit Card */}
                <div className="flex-1 bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_16px_rgba(16,38,78,0.03)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-[#eef4ff] flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5 text-[#1a56db]" />
                    </div>
                    <div className="space-y-0.5">
                      <h3 className="text-base font-bold text-[#16243d]">
                        {visit.hospital_name}
                      </h3>
                      <p className="text-sm text-[#475569]">
                        <span className="font-semibold text-[#16243d]">Diagnosis:</span>{" "}
                        {visit.diagnosis || "General Consultation"}
                      </p>
                      {medSummary ? (
                        <p className="text-sm text-[#475569]">
                          <span className="font-semibold text-[#16243d]">Medicines:</span>{" "}
                          {medSummary}
                        </p>
                      ) : testSummary ? (
                        <p className="text-sm text-[#475569]">
                          <span className="font-semibold text-[#16243d]">Tests:</span>{" "}
                          {testSummary}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedVisit(visit)}
                    className="inline-flex items-center justify-center gap-1.5 self-start sm:self-center px-3.5 py-2 rounded-xl bg-[#eef4ff] hover:bg-[#dfeaff] text-[#1a56db] text-xs font-semibold transition shrink-0 cursor-pointer"
                  >
                    <span>{t(lang, "viewDetails")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Visit Details Modal */}
      {selectedVisit && (
        <div className="fixed inset-0 z-50 bg-[#0f172a]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-[#dce7f7] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e3ebf6] bg-[#f8fbff] flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#16243d]">
                  {selectedVisit.hospital_name}
                </h3>
                <p className="text-xs text-[#5a6b84]">
                  {selectedVisit.visit_date}
                  {selectedVisit.doctor_name ? ` • ${selectedVisit.doctor_name}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVisit(null)}
                className="p-1.5 rounded-lg text-[#64748b] hover:bg-[#eef4ff] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#64748b]">
                  Diagnosis
                </p>
                <p className="text-sm font-semibold text-[#16243d] mt-0.5">
                  {selectedVisit.diagnosis || "Not specified"}
                </p>
              </div>

              {selectedVisit.medicines.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#64748b] mb-2 flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-[#16a34a]" /> Medicines
                  </p>
                  <div className="space-y-1.5">
                    {selectedVisit.medicines.map((m, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-[#f8fbff] border border-[#e3ebf6] px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-[#16243d]">{m.medicine_name}</span>
                        {m.dosage && <span className="text-[#475569]"> • {m.dosage}</span>}
                        {m.frequency && <span className="text-[#475569]"> • {m.frequency}</span>}
                        {m.duration && <span className="text-[#475569]"> ({m.duration})</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedVisit.tests.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#64748b] mb-2 flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-[#0891b2]" /> Medical Tests
                  </p>
                  <div className="space-y-1.5">
                    {selectedVisit.tests.map((test, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-[#f8fbff] border border-[#e3ebf6] px-3 py-2 text-xs flex items-center justify-between"
                      >
                        <span className="font-semibold text-[#16243d]">
                          {test.test_name}
                          {test.result ? ` — ${test.result}` : ""}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            test.status === "completed"
                              ? "bg-[#eafaf0] text-[#166534]"
                              : "bg-[#fff4ec] text-[#c2410c]"
                          }`}
                        >
                          {test.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedVisit.notes && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#64748b]">
                    Notes
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5">{selectedVisit.notes}</p>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#e3ebf6] bg-[#f8fbff] flex items-center justify-between">
              <button
                type="button"
                disabled={deletingId === selectedVisit.visit_id}
                onClick={() => handleDelete(selectedVisit.visit_id)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#dc2626] hover:bg-[#fef2f2] px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Visit</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedVisit(null)}
                className="px-4 py-2 rounded-xl bg-[#1a56db] text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
