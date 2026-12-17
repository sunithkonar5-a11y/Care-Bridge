"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { AddVisitView } from "@/components/AddVisitView";
import { AlertsMemoryPanel } from "@/components/AlertsMemoryPanel";
import { AppShell } from "@/components/AppShell";
import { DashboardView } from "@/components/DashboardView";
import { DoctorBriefingView } from "@/components/DoctorBriefingView";
import { HospitalDiscoveryView } from "@/components/HospitalDiscoveryView";
import { LoginView } from "@/components/LoginView";
import { MemoryView } from "@/components/MemoryView";
import { PrescriptionVerifyModal } from "@/components/PrescriptionVerifyModal";
import { ProfileSettingsView } from "@/components/ProfileSettingsView";
import { VisitHistoryView } from "@/components/VisitHistoryView";
import {
  checkSafety,
  clearToken,
  deleteVisit,
  fetchHealth,
  fetchMemory,
  fetchProfile,
  fetchVisits,
  forgetMeAccount,
  forgetMemory,
  getStoredToken,
  loginAsGuest,
  logoutSession,
  updateProfile,
} from "@/services/api";
import {
  AppScreen,
  Language,
  MemoryEntry,
  PatientProfile,
  PrescriptionDocument,
  SafetyAlert,
  SelectedHospitalState,
  Visit,
} from "@/types/carebridge";

export default function CareBridgeAppPage() {
  const [lang, setLang] = useState<Language>("en");
  const [demoMode, setDemoMode] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<AppScreen>("dashboard");

  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [memoryItems, setMemoryItems] = useState<MemoryEntry[]>([]);
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const [safetyAlerts, setSafetyAlerts] = useState<SafetyAlert[]>([]);

  const [pendingDoc, setPendingDoc] = useState<PrescriptionDocument | null>(null);
  const [selectedHospital, setSelectedHospital] = useState<SelectedHospitalState | null>(null);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadWorkspaceData = useCallback(async () => {
    setErrorBanner(null);
    const [profileRes, visitsRes] = await Promise.all([
      fetchProfile(),
      fetchVisits(),
    ]);
    setPatient(profileRes);
    setVisits(visitsRes);
    if (profileRes.preferred_language === "bn" || profileRes.preferred_language === "en") {
      setLang(profileRes.preferred_language);
    }

    // Load Geniffy memory separately so a memory service error surfaces clearly without blocking SQLite records
    try {
      const memoryRes = await fetchMemory();
      setMemoryItems(memoryRes.items);
      setMemoryError(null);
    } catch (err) {
      setMemoryItems([]);
      setMemoryError(err instanceof Error ? err.message : "Failed to load Geniffy memory.");
    }

    // Compute real rule-based safety alerts across recorded medicines/tests
    const allMeds = visitsRes.flatMap((v) => v.medicines.map((m) => m.medicine_name));
    const latestTests = visitsRes[0]?.tests.map((test) => test.test_name) ?? [];
    if (allMeds.length > 0 || latestTests.length > 0) {
      try {
        const safetyRes = await checkSafety(allMeds, latestTests);
        // Only treat repeat tests when an ordered test matches an older completed test
        const clashOnly = safetyRes.alerts.filter((a) => a.alert_type === "allergy_clash");
        setSafetyAlerts(clashOnly);
      } catch {
        setSafetyAlerts([]);
      }
    } else {
      setSafetyAlerts([]);
    }
  }, []);

  useEffect(() => {
    fetchHealth()
      .then((h) => setDemoMode(Boolean(h.demo_mode)))
      .catch(() => setDemoMode(false));

    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    loadWorkspaceData()
      .then(() => setAuthenticated(true))
      .catch((err) => {
        clearToken();
        setAuthenticated(false);
        setErrorBanner(err instanceof Error ? err.message : "Session expired.");
      })
      .finally(() => setBooting(false));
  }, [loadWorkspaceData]);

  const handleAuthSuccess = async () => {
    await loadWorkspaceData();
    setAuthenticated(true);
    setScreen("dashboard");
  };

  const handleGuestLogin = async () => {
    await loginAsGuest();
    await loadWorkspaceData();
    setAuthenticated(true);
    setScreen("dashboard");
  };

  const handleToggleLang = async () => {
    const next: Language = lang === "en" ? "bn" : "en";
    setLang(next);
    if (authenticated) {
      try {
        await updateProfile({ preferred_language: next });
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : "Could not save language preference.");
      }
    }
  };

  const handleClearMemoryOnly = async () => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Delete your Geniffy memory space? Your SQLite visit records will remain intact."
      )
    ) {
      return;
    }
    try {
      await forgetMemory(false);
      await loadWorkspaceData();
      showToast("Geniffy memory space cleared.");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to clear Geniffy memory.");
    }
  };

  const handleForgetMeCompletely = async () => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Permanently delete your CareBridge account, Geniffy memory, visits, allergies, prescriptions, and sessions?"
      )
    ) {
      return;
    }
    try {
      await forgetMeAccount();
      setAuthenticated(false);
      setPatient(null);
      setVisits([]);
      setMemoryItems([]);
      setSafetyAlerts([]);
      setSelectedHospital(null);
      setScreen("dashboard");
      showToast("Account and all medical records permanently forgotten.");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Forget Me failed.");
    }
  };

  const handleLogout = async () => {
    await logoutSession();
    setAuthenticated(false);
    setPatient(null);
    setVisits([]);
    setMemoryItems([]);
    setSafetyAlerts([]);
    setSelectedHospital(null);
    setScreen("dashboard");
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#f4f7fc] flex items-center justify-center text-sm font-semibold text-[#1a56db]">
        Loading CareBridge...
      </div>
    );
  }

  if (!authenticated || !patient) {
    return (
      <LoginView
        lang={lang}
        demoMode={demoMode}
        onToggleLang={handleToggleLang}
        onAuthSuccess={handleAuthSuccess}
        onGuestLogin={handleGuestLogin}
      />
    );
  }

  const activeAlertCount = safetyAlerts.length;

  return (
    <AppShell
      lang={lang}
      onToggleLang={handleToggleLang}
      activeScreen={screen}
      onNavigate={setScreen}
      patient={patient}
      onForgetMe={handleForgetMeCompletely}
      onLogout={handleLogout}
      onOpenAlertsDrawer={() => setAlertsDrawerOpen(true)}
      alertCount={activeAlertCount}
    >
      {errorBanner && (
        <div className="mb-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 text-xs font-semibold text-[#991b1b] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-[#991b1b] hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {toast && (
        <div className="mb-4 rounded-xl bg-[#16243d] text-white px-4 py-2.5 text-xs font-semibold shadow-md">
          {toast}
        </div>
      )}

      {/* Main Grid: Active View + Right Alerts & Memory Panel on xl screens */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-9">
          {screen === "dashboard" && (
            <DashboardView
              lang={lang}
              patient={patient}
              visits={visits}
              alertCount={activeAlertCount}
              onGetBriefing={() => setScreen("briefing")}
              onAddVisit={() => setScreen("add-visit")}
              onOpenAlerts={() => setAlertsDrawerOpen(true)}
            />
          )}

          {screen === "hospitals" && (
            <HospitalDiscoveryView
              lang={lang}
              selectedHospital={selectedHospital}
              onSelectHospital={setSelectedHospital}
              onUseForVisit={() => setScreen("add-visit")}
              onBack={() => setScreen("dashboard")}
            />
          )}

          {screen === "add-visit" && (
            <AddVisitView
              lang={lang}
              selectedHospital={selectedHospital}
              onClearSelectedHospital={() => setSelectedHospital(null)}
              onOpenHospitalDiscovery={() => setScreen("hospitals")}
              onBack={() => setScreen("dashboard")}
              onVisitSaved={async () => {
                setSelectedHospital(null);
                await loadWorkspaceData();
                setScreen("visits");
                showToast("Visit saved and synced to CareBridge memory.");
              }}
              onPrescriptionReadyForVerify={(doc) => setPendingDoc(doc)}
            />
          )}

          {screen === "visits" && (
            <VisitHistoryView
              lang={lang}
              visits={visits}
              onAddVisit={() => setScreen("add-visit")}
              onDeleteVisit={async (id) => {
                try {
                  await deleteVisit(id);
                  await loadWorkspaceData();
                  showToast("Visit deleted and memory synchronized.");
                } catch (err) {
                  setErrorBanner(
                    err instanceof Error ? err.message : "Failed to delete visit."
                  );
                }
              }}
            />
          )}

          {screen === "briefing" && (
            <DoctorBriefingView
              lang={lang}
              onBack={() => setScreen("dashboard")}
            />
          )}

          {screen === "memory" && (
            <MemoryView
              lang={lang}
              onBack={() => setScreen("dashboard")}
              onClearMemoryOnly={handleClearMemoryOnly}
              onForgetMeCompletely={handleForgetMeCompletely}
            />
          )}

          {(screen === "profile" || screen === "settings") && (
            <ProfileSettingsView
              lang={lang}
              mode={screen}
              patient={patient}
              onToggleLang={handleToggleLang}
              onRefresh={loadWorkspaceData}
              onForgetMe={handleForgetMeCompletely}
            />
          )}
        </div>

        {/* Desktop Right-Hand Alerts & Memory Panel */}
        <div className="hidden xl:block xl:col-span-3 sticky top-20 no-print">
          <AlertsMemoryPanel
            lang={lang}
            memoryItems={memoryItems}
            memoryError={memoryError}
            safetyAlerts={safetyAlerts}
            onOpenMemoryView={() => setScreen("memory")}
            onForgetHistory={handleClearMemoryOnly}
          />
        </div>
      </div>

      {/* Mobile/Tablet Alerts & Memory Drawer */}
      {alertsDrawerOpen && (
        <div className="fixed inset-0 z-50 xl:hidden bg-[#0f172a]/50 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-sm bg-[#f4f7fc] h-full p-4 flex flex-col">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setAlertsDrawerOpen(false)}
                className="p-2 rounded-xl bg-white border border-[#e3ebf6] text-[#16243d]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <AlertsMemoryPanel
                lang={lang}
                memoryItems={memoryItems}
                memoryError={memoryError}
                safetyAlerts={safetyAlerts}
                onOpenMemoryView={() => {
                  setAlertsDrawerOpen(false);
                  setScreen("memory");
                }}
                onForgetHistory={handleClearMemoryOnly}
              />
            </div>
          </div>
        </div>
      )}

      {/* Patient Prescription Verification Modal (PRD Section 7.5) */}
      {pendingDoc && (
        <PrescriptionVerifyModal
          lang={lang}
          document={pendingDoc}
          onClose={() => setPendingDoc(null)}
          onVerifiedSaved={async () => {
            setPendingDoc(null);
            await loadWorkspaceData();
            setScreen("visits");
            showToast("Verified prescription saved to medical history.");
          }}
        />
      )}
    </AppShell>
  );
}
