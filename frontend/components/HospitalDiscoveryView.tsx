"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Info,
  Loader2,
  MapPin,
  PlusCircle,
  Search,
  X,
} from "lucide-react";
import { t } from "@/lib/i18n";
import {
  fetchHospitalCities,
  fetchHospitalsByCity,
  selectHospitalRecord,
} from "@/services/api";
import {
  DiscoveredHospital,
  HospitalCategory,
  HospitalCityGroup,
  Language,
  SelectedHospitalState,
} from "@/types/carebridge";

interface HospitalDiscoveryViewProps {
  lang: Language;
  selectedHospital: SelectedHospitalState | null;
  onSelectHospital: (hospital: SelectedHospitalState | null) => void;
  onUseForVisit: () => void;
  onBack: () => void;
}

const CUSTOM_CITY_VALUE = "__custom__";

function typeBadgeLabel(lang: Language, type?: HospitalCategory | null): string | null {
  if (type === "government") return t(lang, "typeGovernment");
  if (type === "private") return t(lang, "typePrivate");
  if (type === "specialist") return t(lang, "typeSpecialist");
  return null;
}

function typeBadgeClass(type?: HospitalCategory | null): string {
  if (type === "government") {
    return "bg-verified-bg border border-verified-border text-verified-text";
  }
  if (type === "specialist") {
    return "bg-clinical-teal-soft border border-clinical-teal-border text-clinical-teal-ink";
  }
  return "bg-clinical-blue-soft border border-clinical-blue-border text-clinical-blue";
}

export function HospitalDiscoveryView({
  lang,
  selectedHospital,
  onSelectHospital,
  onUseForVisit,
  onBack,
}: HospitalDiscoveryViewProps) {
  const [stateGroups, setStateGroups] = useState<HospitalCityGroup[]>([]);
  const [selectedState, setSelectedState] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [customCity, setCustomCity] = useState("");
  const [nameQuery, setNameQuery] = useState("");

  const [results, setResults] = useState<DiscoveredHospital[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Manual "Other / Not listed" state
  const [showOtherInput, setShowOtherInput] = useState(false);
  const [manualHospitalName, setManualHospitalName] = useState("");

  useEffect(() => {
    let active = true;
    fetchHospitalCities()
      .then((res) => {
        if (!active || !res.states?.length) return;
        setStateGroups(res.states);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load states and cities.");
      });
    return () => {
      active = false;
    };
  }, []);

  const currentCities = useMemo(() => {
    return stateGroups.find((g) => g.state === selectedState)?.cities ?? [];
  }, [stateGroups, selectedState]);

  const effectiveCity =
    selectedCity === CUSTOM_CITY_VALUE ? customCity.trim() : selectedCity.trim();

  const loadHospitalsForCity = async (stateVal: string, cityVal: string) => {
    setError(null);
    if (stateVal.trim().length < 2 || cityVal.trim().length < 2) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setHasSearched(true);
    try {
      const response = await fetchHospitalsByCity({
        state: stateVal.trim(),
        city: cityVal.trim(),
      });
      setResults(response.hospitals);
    } catch (err) {
      setResults([]);
      setError(err instanceof Error ? err.message : "Failed to load hospitals.");
    } finally {
      setLoading(false);
    }
  };

  // Changing state resets city, hospital list, filter, and selected hospital
  const handleStateChange = (nextState: string) => {
    setSelectedState(nextState);
    setSelectedCity("");
    setCustomCity("");
    setNameQuery("");
    setResults([]);
    setHasSearched(false);
    setShowOtherInput(false);
    setManualHospitalName("");
    setError(null);
    onSelectHospital(null);
  };

  // Changing city resets hospital selection and loads hospitals for that city
  const handleCityChange = (nextCity: string) => {
    setSelectedCity(nextCity);
    setCustomCity("");
    setNameQuery("");
    setShowOtherInput(false);
    setManualHospitalName("");
    setError(null);
    onSelectHospital(null);

    if (nextCity && nextCity !== CUSTOM_CITY_VALUE && selectedState) {
      void loadHospitalsForCity(selectedState, nextCity);
    } else {
      setResults([]);
      setHasSearched(false);
    }
  };

  const handleSelectCard = async (hospital: DiscoveredHospital) => {
    setError(null);
    setSelectingId(hospital.hospital_id);
    try {
      const savedCatalog = await selectHospitalRecord(hospital);
      setShowOtherInput(false);
      onSelectHospital({
        ...hospital,
        catalog_id: savedCatalog.id,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not select hospital.");
    } finally {
      setSelectingId(null);
    }
  };

  const handleUseManualHospital = () => {
    setError(null);
    const trimmed = manualHospitalName.replace(/\s+/g, " ").trim();
    if (!trimmed) {
      setError(t(lang, "blankHospitalError"));
      return;
    }

    const manualPlaceId = `manual-${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    onSelectHospital({
      hospital_id: manualPlaceId,
      hospital_name: trimmed,
      state: selectedState.trim(),
      city: effectiveCity,
      locality: null,
      hospital_type: null,
      provider: "carebridge_manual_entry",
      provider_place_id: manualPlaceId,
      name: trimmed,
      facility_type: "hospital",
      source_label: "Patient Manual Entry",
      attribution: t(lang, "demoHospitalDisclaimer"),
      catalog_id: null,
    });
  };

  // Alphabetical filter by hospital name or locality
  const visibleResults = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    const list = !q
      ? results
      : results.filter((h) => {
          const text = `${h.hospital_name} ${h.locality || ""} ${h.hospital_type || ""}`.toLowerCase();
          return text.includes(q);
        });
    return [...list].sort((a, b) => a.hospital_name.localeCompare(b.hospital_name));
  }, [results, nameQuery]);

  return (
    <div className="space-y-5">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="cb-interactive inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] text-sm font-medium text-clinical-blue hover:text-clinical-blue-dark mb-3 cursor-pointer rounded-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t(lang, "backToDashboard")}</span>
        </button>

        <h1 className="cb-title-page">
          {t(lang, "hospitalDiscoveryTitle")}
        </h1>
        <p className="text-sm text-ink-muted mt-0.5">
          {t(lang, "hospitalDiscoverySub")}
        </p>
      </div>

      {/* Selected Hospital Banner */}
      {selectedHospital && (
        <div className="bg-clinical-blue-soft border border-clinical-blue-border rounded-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-clinical-blue text-white text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t(lang, "selectedHospitalLabel")}
              </span>
              {typeBadgeLabel(lang, selectedHospital.hospital_type) && (
                <span
                  className={`cb-badge px-2 py-0.5 ${typeBadgeClass(
                    selectedHospital.hospital_type
                  )}`}
                >
                  {typeBadgeLabel(lang, selectedHospital.hospital_type)}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-ink">
              {selectedHospital.hospital_name || selectedHospital.name}
            </h2>
            {(selectedHospital.locality || selectedHospital.city || selectedHospital.state) && (
              <p className="text-xs text-ink-secondary">
                {[selectedHospital.locality, selectedHospital.city, selectedHospital.state]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onUseForVisit}
              className="cb-btn-primary min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm shadow-xs"
            >
              {t(lang, "useForVisitBtn")}
            </button>
            <button
              type="button"
              onClick={() => onSelectHospital(null)}
              className="cb-btn-secondary min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t(lang, "clearSelectionBtn")}</span>
            </button>
          </div>
        </div>
      )}

      {/* State -> City -> Filter Controls */}
      <div className="cb-card p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* State Dropdown */}
          <div>
            <label htmlFor="hospital-state-select" className="block cb-label mb-1.5">
              {t(lang, "stateLabel")}
            </label>
            <select
              id="hospital-state-select"
              value={selectedState}
              onChange={(e) => handleStateChange(e.target.value)}
              className="cb-input px-3.5 py-2.5"
            >
              <option value="">{t(lang, "selectStatePlaceholder")}</option>
              {stateGroups.map((group) => (
                <option key={group.state} value={group.state}>
                  {group.state}
                </option>
              ))}
            </select>
          </div>

          {/* City Dropdown + Custom City Option */}
          <div>
            <label htmlFor="hospital-city-select" className="block cb-label mb-1.5">
              {t(lang, "cityLabel")}
            </label>
            <select
              id="hospital-city-select"
              value={selectedCity}
              disabled={!selectedState}
              onChange={(e) => handleCityChange(e.target.value)}
              className="cb-input px-3.5 py-2.5"
            >
              <option value="">{t(lang, "selectCityPlaceholder")}</option>
              {currentCities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              {selectedState && (
                <option value={CUSTOM_CITY_VALUE}>{t(lang, "enterCustomCityOption")}</option>
              )}
            </select>

            {selectedState && selectedCity === CUSTOM_CITY_VALUE && (
              <div className="mt-2 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customCity}
                  onChange={(e) => setCustomCity(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (customCity.trim().length >= 2) {
                        void loadHospitalsForCity(selectedState, customCity.trim());
                      }
                    }
                  }}
                  aria-label={t(lang, "customCityPlaceholder")}
                  placeholder={t(lang, "customCityPlaceholder")}
                  className="cb-input flex-1 min-w-0 px-3.5 py-2 bg-surface"
                />
                <button
                  type="button"
                  disabled={loading || customCity.trim().length < 2}
                  onClick={() => void loadHospitalsForCity(selectedState, customCity.trim())}
                  className="cb-btn-primary min-h-[44px] sm:min-h-[40px] px-4 py-2 text-xs shrink-0"
                >
                  {t(lang, "searchHospitalsBtn")}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Name / Locality Filter */}
        {hasSearched && results.length > 0 && (
          <div className="pt-3 border-t border-border">
            <label htmlFor="hospital-name-filter" className="block cb-label mb-1.5">
              {t(lang, "filterByNameLabel")}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="hospital-name-filter"
                type="text"
                value={nameQuery}
                onChange={(e) => setNameQuery(e.target.value)}
                placeholder={t(lang, "filterByNamePlaceholder")}
                className="cb-input pl-10 pr-3.5 py-2"
              />
            </div>
          </div>
        )}

        <div className="cb-status-info px-3.5 py-2.5 text-[11px] flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-info-accent shrink-0 mt-0.5" />
          <span>{t(lang, "demoHospitalDisclaimer")}</span>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div role="alert" className="cb-status-allergy px-4 py-3.5 text-xs sm:text-sm font-medium flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-allergy-accent shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="cb-card p-8 flex flex-col items-center justify-center gap-2 text-sm font-semibold text-clinical-blue">
          <Loader2 className="w-6 h-6 animate-spin text-clinical-teal" />
          <span>{t(lang, "searchingHospitalsMsg")}</span>
        </div>
      )}

      {/* Empty State */}
      {!loading && hasSearched && visibleResults.length === 0 && (
        <div className="cb-card p-6 text-center">
          <Building2 className="w-7 h-7 text-ink-muted mx-auto mb-2" />
          <p className="text-sm font-medium text-ink-muted">{t(lang, "noHospitalsFound")}</p>
        </div>
      )}

      {/* Alphabetical Hospital List */}
      {!loading && visibleResults.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleResults.map((hospital) => {
            const isSelected = selectedHospital?.hospital_id === hospital.hospital_id;
            const badge = typeBadgeLabel(lang, hospital.hospital_type);
            return (
              <div
                key={hospital.hospital_id}
                className={`cb-card p-4 sm:p-5 flex flex-col justify-between gap-3 transition ${
                  isSelected
                    ? "border-clinical-blue ring-2 ring-clinical-blue/15"
                    : ""
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="cb-badge px-2 py-0.5 bg-clinical-blue-soft text-clinical-blue">
                      {t(lang, "hospitalTypeBadge")}
                    </span>
                    {badge && (
                      <span className={`cb-badge px-2 py-0.5 ${typeBadgeClass(hospital.hospital_type)}`}>
                        {badge}
                      </span>
                    )}
                  </div>
                  <h3 className="cb-title-card leading-snug">
                    {hospital.hospital_name}
                  </h3>
                  <p className="text-xs font-medium text-ink-muted flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-clinical-teal shrink-0" />
                    <span>
                      {[hospital.locality, hospital.city, hospital.state]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </p>
                </div>

                <div className="pt-2.5 border-t border-border flex items-center justify-end">
                  <button
                    type="button"
                    disabled={selectingId === hospital.hospital_id}
                    onClick={() => void handleSelectCard(hospital)}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 rounded-control text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? "cb-interactive cb-status-verified"
                        : "cb-btn-primary"
                    }`}
                  >
                    {selectingId === hospital.hospital_id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isSelected ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-verified-accent" />
                    ) : null}
                    <span>
                      {isSelected ? t(lang, "selectedBadge") : t(lang, "selectHospitalBtn")}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Always-visible "Other / Not listed" Manual Entry Option */}
      <div className="bg-surface rounded-card border border-dashed border-clinical-blue-border p-4 sm:p-5 space-y-3 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-ink">
              {t(lang, "otherNotListedOption")}
            </h3>
            <p className="cb-caption mt-0.5">
              {t(lang, "otherHospitalPrompt")}
            </p>
          </div>
          {!showOtherInput && (
            <button
              type="button"
              onClick={() => setShowOtherInput(true)}
              className="cb-btn-soft self-start sm:self-auto min-h-[40px] sm:min-h-[36px] px-3.5 py-2 text-xs border border-clinical-blue-border"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{t(lang, "otherNotListedOption")}</span>
            </button>
          )}
        </div>

        {showOtherInput && (
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualHospitalName}
              onChange={(e) => setManualHospitalName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleUseManualHospital();
                }
              }}
              aria-label={t(lang, "manualHospitalPlaceholder")}
              placeholder={t(lang, "manualHospitalPlaceholder")}
              className="cb-input flex-1 min-w-0 px-3.5 py-2.5"
            />
            <button
              type="button"
              onClick={handleUseManualHospital}
              className="cb-btn-primary min-h-[44px] px-4 py-2.5 text-xs sm:text-sm shrink-0"
            >
              {t(lang, "useManualHospitalBtn")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
