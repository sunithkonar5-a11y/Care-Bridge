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
  if (type === "government") return "bg-[#eafaf0] text-[#166534]";
  if (type === "specialist") return "bg-[#fff4ec] text-[#c2410c]";
  return "bg-[#eef4ff] text-[#1a56db]";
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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1a56db] hover:text-[#1545b5] mb-3 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t(lang, "backToDashboard")}</span>
        </button>

        <h1 className="text-2xl font-bold text-[#16243d]">
          {t(lang, "hospitalDiscoveryTitle")}
        </h1>
        <p className="text-sm text-[#5a6b84] mt-0.5">
          {t(lang, "hospitalDiscoverySub")}
        </p>
      </div>

      {/* Selected Hospital Banner */}
      {selectedHospital && (
        <div className="bg-[#eef4ff] border border-[#bfd5fb] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1a56db] text-white text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t(lang, "selectedHospitalLabel")}
              </span>
              {typeBadgeLabel(lang, selectedHospital.hospital_type) && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${typeBadgeClass(
                    selectedHospital.hospital_type
                  )}`}
                >
                  {typeBadgeLabel(lang, selectedHospital.hospital_type)}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#16243d]">
              {selectedHospital.hospital_name || selectedHospital.name}
            </h2>
            {(selectedHospital.locality || selectedHospital.city || selectedHospital.state) && (
              <p className="text-xs text-[#4a5c78]">
                {[selectedHospital.locality, selectedHospital.city, selectedHospital.state]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onUseForVisit}
              className="px-4 py-2 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              {t(lang, "useForVisitBtn")}
            </button>
            <button
              type="button"
              onClick={() => onSelectHospital(null)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#c7daf7] bg-white hover:bg-[#f8fafc] text-xs font-semibold text-[#4a5c78] transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t(lang, "clearSelectionBtn")}</span>
            </button>
          </div>
        </div>
      )}

      {/* State -> City -> Filter Controls */}
      <div className="bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_6px_24px_rgba(16,38,78,0.04)] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* State Dropdown */}
          <div>
            <label className="block text-xs font-semibold text-[#16243d] mb-1.5">
              {t(lang, "stateLabel")}
            </label>
            <select
              value={selectedState}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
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
            <label className="block text-xs font-semibold text-[#16243d] mb-1.5">
              {t(lang, "cityLabel")}
            </label>
            <select
              value={selectedCity}
              disabled={!selectedState}
              onChange={(e) => handleCityChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] disabled:opacity-60 text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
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
              <div className="mt-2 flex gap-2">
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
                  placeholder={t(lang, "customCityPlaceholder")}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-[#d5e1f2] bg-white text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
                />
                <button
                  type="button"
                  disabled={loading || customCity.trim().length < 2}
                  onClick={() => void loadHospitalsForCity(selectedState, customCity.trim())}
                  className="px-4 py-2 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {t(lang, "searchHospitalsBtn")}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Name / Locality Filter */}
        {hasSearched && results.length > 0 && (
          <div className="pt-3 border-t border-[#edf2fa]">
            <label className="block text-xs font-semibold text-[#16243d] mb-1.5">
              {t(lang, "filterByNameLabel")}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={nameQuery}
                onChange={(e) => setNameQuery(e.target.value)}
                placeholder={t(lang, "filterByNamePlaceholder")}
                className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] placeholder:text-[#8697ae] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
              />
            </div>
          </div>
        )}

        <div className="rounded-xl bg-[#f8fafc] border border-[#e3ebf6] px-3.5 py-2.5 text-[11px] text-[#5a6b84] flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-[#1a56db] shrink-0 mt-0.5" />
          <span>{t(lang, "demoHospitalDisclaimer")}</span>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-2xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3.5 text-xs sm:text-sm font-medium text-[#b91c1c] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="bg-white rounded-2xl border border-[#e3ebf6] p-8 flex flex-col items-center justify-center gap-2 text-sm font-semibold text-[#1a56db]">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>{t(lang, "searchingHospitalsMsg")}</span>
        </div>
      )}

      {/* Empty State */}
      {!loading && hasSearched && visibleResults.length === 0 && (
        <div className="bg-white rounded-2xl border border-[#e3ebf6] p-6 text-center">
          <Building2 className="w-7 h-7 text-[#94a3b8] mx-auto mb-2" />
          <p className="text-sm font-medium text-[#5a6b84]">{t(lang, "noHospitalsFound")}</p>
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
                className={`bg-white rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3 transition shadow-[0_4px_16px_rgba(16,38,78,0.03)] ${
                  isSelected
                    ? "border-[#1a56db] ring-2 ring-[#1a56db]/15"
                    : "border-[#e3ebf6]"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-[#eef4ff] text-[#1a56db] text-[11px] font-bold">
                      {t(lang, "hospitalTypeBadge")}
                    </span>
                    {badge && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${typeBadgeClass(
                          hospital.hospital_type
                        )}`}
                      >
                        {badge}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-[#16243d] leading-snug">
                    {hospital.hospital_name}
                  </h3>
                  <p className="text-xs font-medium text-[#64748b] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#1a56db] shrink-0" />
                    <span>
                      {[hospital.locality, hospital.city, hospital.state]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </p>
                </div>

                <div className="pt-2.5 border-t border-[#edf2fa] flex items-center justify-end">
                  <button
                    type="button"
                    disabled={selectingId === hospital.hospital_id}
                    onClick={() => void handleSelectCard(hospital)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? "bg-[#eafaf0] text-[#166534] border border-[#bbf7d0]"
                        : "bg-[#1a56db] hover:bg-[#1545b5] text-white"
                    }`}
                  >
                    {selectingId === hospital.hospital_id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isSelected ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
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
      <div className="bg-white rounded-2xl border border-dashed border-[#c7daf7] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#16243d]">
              {t(lang, "otherNotListedOption")}
            </h3>
            <p className="text-xs text-[#5a6b84] mt-0.5">
              {t(lang, "otherHospitalPrompt")}
            </p>
          </div>
          {!showOtherInput && (
            <button
              type="button"
              onClick={() => setShowOtherInput(true)}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl border border-[#d5e1f2] bg-[#f4f8ff] hover:bg-[#e8f0fe] text-xs font-semibold text-[#1a56db] cursor-pointer"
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
              placeholder={t(lang, "manualHospitalPlaceholder")}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#d5e1f2] bg-[#fafcff] text-sm text-[#16243d] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/25 focus:border-[#1a56db]"
            />
            <button
              type="button"
              onClick={handleUseManualHospital}
              className="px-4 py-2.5 rounded-xl bg-[#1a56db] hover:bg-[#1545b5] text-white text-xs sm:text-sm font-semibold shrink-0 cursor-pointer"
            >
              {t(lang, "useManualHospitalBtn")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
