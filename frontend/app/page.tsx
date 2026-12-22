"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, X } from "lucide-react";
import { AlertsMemoryPanel } from "@/components/AlertsMemoryPanel";
import { AppShell } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import { DashboardView } from "@/components/DashboardView";
import { DoctorBriefingView } from "@/components/DoctorBriefingView";
import { LoginView } from "@/components/LoginView";
import { MemoryView } from "@/components/MemoryView";
import { ProfileSettingsView } from "@/components/ProfileSettingsView";
import {
  AddVisitSkeleton,
  AppShellSkeleton,
  HospitalDiscoverySkeleton,
  PrescriptionVerifyModalSkeleton,
  VoiceAssistantSkeleton,
} from "@/components/Skeleton";
import { VisitHistoryView } from "@/components/VisitHistoryView";
import { t } from "@/lib/i18n";

const AddVisitView = dynamic(
  () => import("@/components/AddVisitView").then((m) => m.AddVisitView),
  { ssr: false, loading: () => <AddVisitSkeleton /> }
);
const HospitalDiscoveryView = dynamic(
  () =>
    import("@/components/HospitalDiscoveryView").then((m) => m.HospitalDiscoveryView),
  { ssr: false, loading: () => <HospitalDiscoverySkeleton /> }
);
const PrescriptionVerifyModal = dynamic(
  () =>
    import("@/components/PrescriptionVerifyModal").then(
      (m) => m.PrescriptionVerifyModal
    ),
  { ssr: false, loading: () => <PrescriptionVerifyModalSkeleton /> }
);
const VoiceAssistantPanel = dynamic(
  () => import("@/components/VoiceAssistantPanel"),
  { ssr: false, loading: () => <VoiceAssistantSkeleton /> }
);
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
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [safetyAlerts, setSafetyAlerts] = useState<SafetyAlert[]>([]);
  const [safetyLoading, setSafetyLoading] = useState(false);
  const [bootSlow, setBootSlow] = useState(false);
  const workspaceReqIdRef = useRef(0);

  const [pendingDoc, setPendingDoc] = useState<PrescriptionDocument | null>(null);
  const [selectedHospital, setSelectedHospital] = useState<SelectedHospitalState | null>(null);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [visitDrawerOpen, setVisitDrawerOpen] = useState(false);
  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"clear-memory" | "forget-account" | null>(
    null
  );
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadWorkspaceData = useCallback(async () => {
    const reqId = ++workspaceReqIdRef.current;
    setErrorBanner(null);
    const [profileRes, visitsRes] = await Promise.all([
      fetchProfile(),
      fetchVisits(),
    ]);
    if (reqId !== workspaceReqIdRef.current) return;

    setPatient(profileRes);
    setVisits(visitsRes);
    if (profileRes.preferred_language === "bn" || profileRes.preferred_language === "en") {
      setLang(profileRes.preferred_language);
    }

    // Load patient memory in the background so it never blocks initial workspace render
    setMemoryLoading(true);
    void (async () => {
      try {
        const memoryRes = await fetchMemory();
        if (reqId !== workspaceReqIdRef.current) return;
        setMemoryItems(memoryRes.items);
        setMemoryError(null);
      } catch (err) {
        if (reqId !== workspaceReqIdRef.current) return;
        setMemoryItems([]);
        setMemoryError(err instanceof Error ? err.message : "Failed to load saved health memory.");
      } finally {
        if (reqId === workspaceReqIdRef.current) {
          setMemoryLoading(false);
        }
      }
    })();

    // Compute real rule-based safety alerts in the background across recorded medicines/tests
    const allMeds = visitsRes.flatMap((v) => v.medicines.map((m) => m.medicine_name));
    const latestTests = visitsRes[0]?.tests.map((test) => test.test_name) ?? [];
    if (allMeds.length > 0 || latestTests.length > 0) {
      setSafetyLoading(true);
      void (async () => {
        try {
          const safetyRes = await checkSafety(allMeds, latestTests);
          if (reqId !== workspaceReqIdRef.current) return;
          const clashOnly = safetyRes.alerts.filter((a) => a.alert_type === "allergy_clash");
          setSafetyAlerts(clashOnly);
        } catch {
          if (reqId !== workspaceReqIdRef.current) return;
          setSafetyAlerts([]);
        } finally {
          if (reqId === workspaceReqIdRef.current) {
            setSafetyLoading(false);
          }
        }
      })();
    } else {
      setSafetyAlerts([]);
      setSafetyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!booting) {
      setBootSlow(false);
      return;
    }
    const timer = setTimeout(() => setBootSlow(true), 5000);
    return () => clearTimeout(timer);
  }, [booting]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (!alertsDrawerOpen && !visitDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAlertsDrawerOpen(false);
        setVisitDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [alertsDrawerOpen, visitDrawerOpen]);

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
    setConfirmAction("clear-memory");
  };

  const handleForgetMeCompletely = async () => {
    setConfirmAction("forget-account");
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      if (confirmAction === "clear-memory") {
        await forgetMemory(false);
        await loadWorkspaceData();
        showToast("Smart health memory cleared.");
      } else {
        await forgetMeAccount();
        workspaceReqIdRef.current += 1;
        setAuthenticated(false);
        setPatient(null);
        setVisits([]);
        setMemoryItems([]);
        setMemoryError(null);
        setMemoryLoading(false);
        setSafetyAlerts([]);
        setSafetyLoading(false);
        setSelectedHospital(null);
        setVisitDrawerOpen(false);
        setAlertsDrawerOpen(false);
        setScreen("dashboard");
        showToast("Account and all medical records permanently forgotten.");
      }
      setConfirmAction(null);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : confirmAction === "clear-memory"
            ? "Failed to clear smart health memory."
            : "Forget Me failed."
      );
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleLogout = async () => {
    await logoutSession();
    workspaceReqIdRef.current += 1;
    setAuthenticated(false);
    setPatient(null);
    setVisits([]);
    setMemoryItems([]);
    setMemoryError(null);
    setMemoryLoading(false);
    setSafetyAlerts([]);
    setSafetyLoading(false);
    setSelectedHospital(null);
    setVisitDrawerOpen(false);
    setAlertsDrawerOpen(false);
    setScreen("dashboard");
  };

  if (booting) {
    return (
      <AppShellSkeleton
        slowBootMessage={bootSlow ? t(lang, "serverWakingUp") : null}
      />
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
      onOpenAddVisitDrawer={() => setVisitDrawerOpen(true)}
      onOpenVoiceDrawer={() => setVoiceDrawerOpen(true)}
      alertCount={activeAlertCount}
    >
      {errorBanner && (
        <div
          role="alert"
          className="mb-4 cb-status-allergy cb-alert-enter border-l-4 border-l-allergy-accent px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-allergy-accent cb-alert-icon-pulse shrink-0" />
            <span className="break-words">{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
            className="cb-interactive min-h-[36px] sm:min-h-0 text-allergy-text hover:underline cursor-pointer rounded-sm px-2.5 py-1 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 cb-toast-enter rounded-control bg-ink text-white px-4 py-2.5 text-xs font-semibold shadow-elevated"
        >
          {toast}
        </div>
      )}

      {/* Focused Patient-Journey Canvas (Progressive Disclosure: no permanent right-hand clutter) */}
      <div className="min-w-0">
        {screen === "dashboard" && (
          <DashboardView
            lang={lang}
            patient={patient}
            visits={visits}
            alertCount={activeAlertCount}
            memoryLoading={memoryLoading}
            safetyLoading={safetyLoading}
            onGetBriefing={() => setScreen("briefing")}
            onAddVisit={() => setVisitDrawerOpen(true)}
            onOpenAlerts={() => setAlertsDrawerOpen(true)}
            onOpenVoiceAssistant={() => setVoiceDrawerOpen(true)}
          />
        )}

        {screen === "hospitals" && (
          <HospitalDiscoveryView
            lang={lang}
            selectedHospital={selectedHospital}
            onSelectHospital={setSelectedHospital}
            onUseForVisit={() => setVisitDrawerOpen(true)}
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
            patientAllergies={patient.allergies}
            safetyAlerts={safetyAlerts}
            safetyLoading={safetyLoading}
            onAddVisit={() => setVisitDrawerOpen(true)}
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
            memoryLoading={memoryLoading}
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

      {/* Dedicated Slide-Over Drawer: Alerts & Health Memory */}
      {alertsDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, "alertsAndMemory")}
          className="fixed inset-0 z-50 cb-backdrop bg-ink/50 flex justify-end"
        >
          <div className="w-full max-w-md bg-canvas h-full max-h-dvh p-4 flex flex-col cb-drawer-panel shadow-elevated border-l border-border">
            <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-border">
              <p className="text-sm font-bold text-ink">{t(lang, "alertsAndMemory")}</p>
              <button
                type="button"
                onClick={() => setAlertsDrawerOpen(false)}
                aria-label="Close alerts panel"
                className="cb-interactive min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-control bg-surface border border-border-strong text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <AlertsMemoryPanel
                lang={lang}
                memoryItems={memoryItems}
                memoryError={memoryError}
                memoryLoading={memoryLoading}
                safetyAlerts={safetyAlerts}
                safetyLoading={safetyLoading}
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

      {/* Dedicated Slide-Over Drawer: Add Visit & Upload Prescription for OCR */}
      {visitDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, "addNewVisit")}
          className="fixed inset-0 z-50 cb-backdrop bg-ink/50 flex justify-end"
        >
          <div className="w-full max-w-xl bg-canvas h-full max-h-dvh flex flex-col cb-drawer-panel shadow-elevated border-l border-border">
            <div className="px-4 sm:px-6 py-3.5 bg-surface border-b border-border flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-ink">{t(lang, "addNewVisit")}</h2>
                <p className="cb-caption">{t(lang, "recordLatestVisit")}</p>
              </div>
              <button
                type="button"
                onClick={() => setVisitDrawerOpen(false)}
                aria-label="Close add visit drawer"
                className="cb-interactive min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-control bg-surface-subtle border border-border-strong text-ink hover:bg-surface-muted cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <AddVisitView
                lang={lang}
                compact
                selectedHospital={selectedHospital}
                onClearSelectedHospital={() => setSelectedHospital(null)}
                onOpenHospitalDiscovery={() => {
                  setVisitDrawerOpen(false);
                  setScreen("hospitals");
                }}
                onBack={() => setVisitDrawerOpen(false)}
                onVisitSaved={async () => {
                  setVisitDrawerOpen(false);
                  setSelectedHospital(null);
                  await loadWorkspaceData();
                  setScreen("visits");
                  showToast("Visit saved and synced to CareBridge memory.");
                }}
                onPrescriptionReadyForVerify={(doc) => {
                  setVisitDrawerOpen(false);
                  setPendingDoc(doc);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Multilingual Voice Assistant Slide-Over Drawer */}
      {voiceDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, "voiceAssistantTitle")}
          className="fixed inset-0 z-50 cb-backdrop bg-ink/50 flex justify-end"
        >
          <div className="w-full max-w-xl bg-canvas h-full max-h-dvh flex flex-col cb-drawer-panel shadow-elevated border-l border-border">
            <div className="px-4 sm:px-6 py-3.5 bg-surface border-b border-border flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-ink">{t(lang, "voiceAssistantTitle")}</h2>
                <p className="cb-caption">{t(lang, "voiceAssistantSubtitle")}</p>
              </div>
              <button
                type="button"
                onClick={() => setVoiceDrawerOpen(false)}
                aria-label="Close voice assistant drawer"
                className="cb-interactive min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-control bg-surface-subtle border border-border-strong text-ink hover:bg-surface-muted cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <VoiceAssistantPanel
                lang={lang}
                onClose={() => setVoiceDrawerOpen(false)}
                onDataChanged={loadWorkspaceData}
                onNavigateScreen={(target) => setScreen(target)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side OCR Prescription Verification Gate (PRD Section 7.5) */}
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

      {/* Editorial Confirmation Modal for Memory Clear & Account Deletion */}
      <ConfirmModal
        open={confirmAction !== null}
        title={
          confirmAction === "clear-memory"
            ? "Clear smart health memory?"
            : "Delete your CareBridge account?"
        }
        description={
          confirmAction === "clear-memory"
            ? t(lang, "consentTurnOffConfirm")
            : "Permanently delete your CareBridge account, smart health memory, visits, allergies, prescriptions, and sessions?"
        }
        confirmLabel={confirmAction === "clear-memory" ? "Clear Memory" : "Delete Account"}
        cancelLabel={t(lang, "cancel")}
        tone={confirmAction === "clear-memory" ? "caution" : "danger"}
        loading={confirmBusy}
        onConfirm={executeConfirmedAction}
        onCancel={() => {
          if (!confirmBusy) setConfirmAction(null);
        }}
      />
    </AppShell>
  );
}
