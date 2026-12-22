"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  Pill,
  Plus,
  Repeat,
  Stethoscope,
  Trash2,
  X,
} from "lucide-react";
import { Skeleton, VisitHistorySkeleton } from "./Skeleton";
import { t } from "@/lib/i18n";
import { Allergy, Language, SafetyAlert, Visit } from "@/types/carebridge";

interface VisitHistoryViewProps {
  lang: Language;
  visits: Visit[];
  patientAllergies?: Allergy[];
  safetyAlerts?: SafetyAlert[];
  safetyLoading?: boolean;
  loading?: boolean;
  onAddVisit: () => void;
  onDeleteVisit: (visitId: number) => Promise<void>;
}

const NODE_COLORS = [
  "bg-clinical-blue border-clinical-blue-border",
  "bg-clinical-teal border-clinical-teal-border",
  "bg-verified-accent border-verified-border",
  "bg-clinical-blue-dark border-clinical-blue-border",
];

function formatDatePill(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return { month: "—", day: "—", year: "", full: dateStr };
  }
  const month = d.toLocaleString("en-US", { month: "short" }).toUpperCase();
  const day = String(d.getDate()).padStart(2, "0");
  const year = String(d.getFullYear());
  return { month, day, year, full: `${month} ${day}, ${year}` };
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T00:00:00`).getTime();
  const b = new Date(`${dateB}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
  return Math.abs(a - b) / (1000 * 60 * 60 * 24);
}

export function VisitHistoryView({
  lang,
  visits,
  patientAllergies = [],
  safetyAlerts = [],
  safetyLoading = false,
  loading = false,
  onAddVisit,
  onDeleteVisit,
}: VisitHistoryViewProps) {
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [expandedVisitIds, setExpandedVisitIds] = useState<Record<number, boolean>>(() =>
    visits[0] ? { [visits[0].visit_id]: true } : {}
  );

  useEffect(() => {
    setConfirmingDelete(false);
    if (!selectedVisit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedVisit(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedVisit]);

  const toggleExpand = (visitId: number) => {
    setExpandedVisitIds((prev) => ({ ...prev, [visitId]: !prev[visitId] }));
  };

  const handleDelete = async (visitId: number) => {
    setDeletingId(visitId);
    try {
      await onDeleteVisit(visitId);
      setSelectedVisit(null);
      setConfirmingDelete(false);
    } finally {
      setDeletingId(null);
    }
  };

  const activeAllergyTerms = patientAllergies
    .filter((a) => a.status === "active")
    .map((a) => a.allergy_name.trim().toLowerCase())
    .filter(Boolean);

  const clashAlertItems = safetyAlerts
    .filter((a) => a.alert_type === "allergy_clash")
    .map((a) => a.item.trim().toLowerCase())
    .filter(Boolean);

  const getVisitSeverities = (visit: Visit) => {
    const clashingMeds = visit.medicines
      .map((m) => m.medicine_name)
      .filter((medName) => {
        const lower = medName.toLowerCase();
        return (
          clashAlertItems.some((item) => lower.includes(item) || item.includes(lower)) ||
          activeAllergyTerms.some((alg) => lower.includes(alg) || alg.includes(lower))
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

  const uniqueHospitalsCount = new Set(
    visits.map((v) => v.hospital_name.trim().toLowerCase()).filter(Boolean)
  ).size;

  if (loading) {
    return <VisitHistorySkeleton />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="cb-title-page">{t(lang, "visitHistoryTitle")}</h1>
          <p className="text-sm text-ink-muted mt-0.5">{t(lang, "visitHistorySub")}</p>
        </div>

        <button
          type="button"
          onClick={onAddVisit}
          className="cb-btn-primary self-start sm:self-auto min-h-[40px] px-4 py-2 text-sm shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, "sideAddVisit")}</span>
        </button>
      </div>

      {visits.length > 0 && (
        <div className="cb-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="cb-data cb-badge px-2.5 py-1 bg-clinical-blue-soft border border-clinical-blue-border text-clinical-blue">
              <CalendarDays className="w-3.5 h-3.5" />
              <span>
                {visits.length} {t(lang, "navVisits")}
              </span>
            </span>
            <span className="cb-data cb-badge px-2.5 py-1 bg-clinical-teal-soft border border-clinical-teal-border text-clinical-teal-ink">
              <Building2 className="w-3.5 h-3.5 text-clinical-teal" />
              <span>
                {uniqueHospitalsCount} {t(lang, "navHospitals")}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap text-[11px]">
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
      )}

      {visits.length === 0 ? (
        <div className="cb-card p-8 text-center">
          <p className="text-sm text-ink-muted">No hospital visits recorded yet.</p>
          <button
            type="button"
            onClick={onAddVisit}
            className="cb-btn-soft mt-3 px-4 py-2 text-sm"
          >
            {t(lang, "addNewVisit")}
          </button>
        </div>
      ) : (
        <div className="relative pl-5 sm:pl-6 space-y-4">
          <div
            aria-hidden="true"
            className="absolute left-[11px] sm:left-[13px] top-4 bottom-4 w-0.5 bg-border-strong"
          />

          {visits.map((visit, idx) => {
            const datePill = formatDatePill(visit.visit_date);
            const nodeClass = NODE_COLORS[idx % NODE_COLORS.length];
            const prevVisit = visits[idx + 1];
            const switchedHospital =
              prevVisit &&
              prevVisit.hospital_name.trim().toLowerCase() !==
                visit.hospital_name.trim().toLowerCase();
            const isExpanded = Boolean(expandedVisitIds[visit.visit_id]);
            const { clashingMeds, repeatTests } = getVisitSeverities(visit);

            return (
              <div key={visit.visit_id} className="relative group">
                <span
                  aria-hidden="true"
                  className={`absolute -left-5 sm:-left-6 top-5 w-6 h-6 rounded-full border-4 border-canvas shadow-xs flex items-center justify-center transition-transform duration-150 group-hover:scale-105 motion-reduce:transform-none ${nodeClass}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                </span>

                <div
                  className={`cb-card cb-card-interactive overflow-hidden ${
                    clashingMeds.length > 0 ? "border-allergy-border" : ""
                  }`}
                >
                  <div className="px-4 sm:px-5 py-3 bg-surface-subtle/85 border-b border-border flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="cb-data cb-badge px-2.5 py-1 rounded-full bg-surface border border-border-strong/70 text-ink shadow-2xs">
                        {datePill.full}
                      </span>
                      <span className="cb-badge px-2.5 py-1 bg-clinical-blue-soft border border-clinical-blue-border text-clinical-blue">
                        <Building2 className="w-3 h-3 shrink-0" />
                        <span>{visit.hospital_name}</span>
                      </span>
                      {idx === 0 && (
                        <span className="cb-badge px-2 py-0.5 bg-ink text-white tracking-wide shadow-2xs">
                          Latest
                        </span>
                      )}
                      {switchedHospital && (
                        <span className="cb-badge px-2 py-0.5 bg-clinical-teal-soft border border-clinical-teal-border text-clinical-teal-ink">
                          Cross-Hospital Transfer
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap" aria-busy={safetyLoading || undefined}>
                      {safetyLoading && clashingMeds.length === 0 && (
                        <Skeleton className="h-5 w-24 rounded-badge" />
                      )}
                      {clashingMeds.length > 0 && (
                        <span className="cb-badge px-2.5 py-1 bg-allergy-pill border border-allergy-border text-allergy-text">
                          <AlertTriangle className="w-3 h-3 text-allergy-accent cb-alert-icon-pulse shrink-0" />
                          <span>Allergy Clash: {clashingMeds.join(", ")}</span>
                        </span>
                      )}
                      {repeatTests.length > 0 && (
                        <span className="cb-badge px-2.5 py-1 bg-caution-bg border border-caution-border text-caution-text">
                          <Repeat className="w-3 h-3 text-caution-accent shrink-0" />
                          <span>30-day Repeat Test: {repeatTests.join(", ")}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <h3 className="text-base font-bold text-ink flex items-start sm:items-center gap-1.5">
                            <Stethoscope className="w-4 h-4 text-clinical-teal shrink-0 mt-1 sm:mt-0" />
                            <span>{visit.diagnosis || "General Consultation"}</span>
                          </h3>
                          {visit.doctor_name && (
                            <span className="text-xs font-medium text-ink-muted">
                              · {visit.doctor_name}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                          <span className="cb-data font-semibold text-ink-secondary">
                            {visit.medicines.length} Rx · {visit.tests.length} Tests
                          </span>
                          {visit.follow_up_date && (
                            <>
                              <span>·</span>
                              <span className="cb-data inline-flex items-center gap-1 text-clinical-teal-ink">
                                <Clock className="w-3 h-3" />
                                Follow-up: {visit.follow_up_date}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleExpand(visit.visit_id)}
                          aria-expanded={isExpanded}
                          className="cb-btn-secondary min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>Expand</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedVisit(visit)}
                          className="cb-btn-soft min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs"
                        >
                          <span>{t(lang, "viewDetails")}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="cb-alert-enter pt-3.5 border-t border-border grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted flex items-center gap-1.5 mb-2">
                            <Pill className="w-3.5 h-3.5 text-verified-accent" />
                            <span>Prescribed Medicines</span>
                          </p>
                          {visit.medicines.length === 0 ? (
                            <p className="cb-caption">No medicines recorded.</p>
                          ) : (
                            <ul className="divide-y divide-border border border-border rounded-control bg-surface-subtle/40 overflow-hidden">
                              {visit.medicines.map((m, i) => {
                                const isClash = clashingMeds.includes(m.medicine_name);
                                return (
                                  <li
                                    key={i}
                                    className={`px-3 py-2 text-xs flex flex-wrap items-baseline justify-between gap-2 transition-colors ${
                                      isClash ? "bg-allergy-bg/75" : "hover:bg-surface-subtle/70"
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
                          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted flex items-center gap-1.5 mb-2">
                            <FlaskConical className="w-3.5 h-3.5 text-clinical-teal" />
                            <span>Diagnostics &amp; Notes</span>
                          </p>
                          {visit.tests.length === 0 && !visit.notes ? (
                            <p className="cb-caption">No diagnostic tests recorded.</p>
                          ) : (
                            <div className="space-y-2">
                              {visit.tests.length > 0 && (
                                <ul className="divide-y divide-border border border-border rounded-control bg-surface-subtle/50">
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
                                <p className="text-xs text-ink-secondary bg-surface-subtle border border-border rounded-control px-3 py-2">
                                  {visit.notes}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Visit Details & Delete Modal */}
      {selectedVisit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="visit-modal-title"
          className="fixed inset-0 z-50 cb-backdrop bg-ink/50 flex items-center justify-center p-4"
        >
          <div className="bg-surface cb-modal-panel w-full max-w-lg max-h-[90dvh] flex flex-col rounded-card border border-border shadow-elevated overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-border bg-surface-subtle flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 id="visit-modal-title" className="text-lg font-bold text-ink">
                  {selectedVisit.hospital_name}
                </h3>
                <p className="cb-data cb-caption">
                  {selectedVisit.visit_date}
                  {selectedVisit.doctor_name ? ` · ${selectedVisit.doctor_name}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVisit(null)}
                aria-label="Close visit details"
                className="cb-interactive min-w-[44px] min-h-[44px] flex items-center justify-center rounded-badge text-ink-muted hover:bg-clinical-blue-soft hover:text-clinical-blue cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Diagnosis
                </p>
                <p className="text-sm font-semibold text-ink mt-0.5">
                  {selectedVisit.diagnosis || "Not specified"}
                </p>
              </div>

              {selectedVisit.medicines.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2 flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-verified-accent" /> Medicines
                  </p>
                  <ul className="divide-y divide-border border border-border rounded-control bg-surface-subtle/50">
                    {selectedVisit.medicines.map((m, i) => (
                      <li key={i} className="px-3 py-2 text-xs flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-bold text-ink">{m.medicine_name}</span>
                        <span className="cb-data text-ink-secondary">
                          {[m.dosage, m.frequency, m.duration].filter(Boolean).join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedVisit.tests.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2 flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-clinical-teal" /> Medical Tests
                  </p>
                  <ul className="divide-y divide-border border border-border rounded-control bg-surface-subtle/50">
                    {selectedVisit.tests.map((test, i) => (
                      <li
                        key={i}
                        className="px-3 py-2 text-xs flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-ink">
                          {test.test_name}
                          {test.result ? (
                            <span className="cb-data text-ink-muted ml-1.5">{test.result}</span>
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
                </div>
              )}

              {selectedVisit.follow_up_date && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Follow-up
                  </p>
                  <p className="cb-data text-xs font-medium text-ink-secondary mt-0.5">
                    {selectedVisit.follow_up_date}
                  </p>
                </div>
              )}

              {selectedVisit.notes && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Notes
                  </p>
                  <p className="text-xs text-ink-secondary mt-0.5">{selectedVisit.notes}</p>
                </div>
              )}
            </div>

            <div className="px-4 sm:px-5 py-3.5 border-t border-border bg-surface-subtle flex items-center justify-between gap-2 flex-wrap shrink-0">
              {!confirmingDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="cb-interactive inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[38px] text-xs font-semibold text-allergy-text hover:bg-allergy-bg px-3 py-1.5 rounded-badge cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Visit</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deletingId === selectedVisit.visit_id}
                    onClick={() => handleDelete(selectedVisit.visit_id)}
                    className="cb-interactive inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[38px] text-xs font-semibold bg-allergy-accent hover:bg-allergy-text text-white px-3 py-1.5 rounded-badge cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {deletingId === selectedVisit.visit_id ? "Deleting..." : "Confirm Delete"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="cb-interactive min-h-[40px] sm:min-h-[38px] text-xs font-semibold text-ink-muted hover:text-ink px-2.5 py-1.5 rounded-badge cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectedVisit(null)}
                className="cb-btn-primary min-h-[40px] sm:min-h-[38px] px-4 py-2 text-xs"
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
