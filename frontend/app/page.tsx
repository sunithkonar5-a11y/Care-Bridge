"use client";

import React, { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { AddVisitView } from "@/components/AddVisitView";
import { AlertsMemoryPanel } from "@/components/AlertsMemoryPanel";
import { AppShell } from "@/components/AppShell";
import { DashboardView } from "@/components/DashboardView";
import { DoctorBriefingView } from "@/components/DoctorBriefingView";
import { LoginView } from "@/components/LoginView";
import { PrescriptionVerifyModal } from "@/components/PrescriptionVerifyModal";
import { ProfileSettingsView } from "@/components/ProfileSettingsView";
import { VisitHistoryView } from "@/components/VisitHistoryView";
import {
  clearToken,
  deleteVisit,
  fetchMemory,
  fetchProfile,
  fetchVisits,
  forgetMemory,
  getStoredToken,
  loginAsGuest,
  loginWithPhone,
  updateProfile,
} from "@/services/api";
import {
  AppScreen,
  Language,
  MemoryEntry,
  PatientProfile,
  PrescriptionDocument,
  Visit,
} from "@/types/carebridge";

export default function CareBridgeAppPage() {
  const [lang, setLang] = useState<Language>("en");
  const [authenticated, setAuthenticated] = useState(false);
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<AppScreen>("dashboard");

  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [memoryItems, setMemoryItems] = useState<MemoryEntry[]>([]);

  const [pendingDoc, setPendingDoc] = useState<PrescriptionDocument | null>(null);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadWorkspaceData = useCallback(async () => {
    const [profileRes, visitsRes, memoryRes] = await Promise.all([
      fetchProfile(),
      fetchVisits(),
      fetchMemory(),
    ]);
    setPatient(profileRes);
    setVisits(visitsRes);
    setMemoryItems(memoryRes.items);
    if (profileRes.preferred_language === "bn" || profileRes.preferred_language === "en") {
      setLang(profileRes.preferred_language);
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    loadWorkspaceData()
      .then(() => setAuthenticated(true))
      .catch(() => {
        clearToken();
        setAuthenticated(false);
      })
      .finally(() => setBooting(false));
  }, [loadWorkspaceData]);

  const handleLogin = async (phone: string, password: string) => {
    await loginWithPhone(phone, password);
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
      } catch {
        // ignore if offline
      }
    }
  };

  const handleForgetHistory = async () => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Forget your CareBridge contextual memory? (You can still keep or wipe records.)"
      )
    ) {
      return;
    }
    await forgetMemory(false);
    await loadWorkspaceData();
    showToast("Contextual memory cleared from CareBridge & Geniffy.");
  };

  const handleLogout = () => {
    clearToken();
    setAuthenticated(false);
    setPatient(null);
    setVisits([]);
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
        onToggleLang={handleToggleLang}
        onLogin={handleLogin}
        onGuestLogin={handleGuestLogin}
      />
    );
  }

  const activeAlertCount = patient.allergies.filter((a) => a.status === "active").length;

  return (
    <AppShell
      lang={lang}
      onToggleLang={handleToggleLang}
      activeScreen={screen}
      onNavigate={setScreen}
      patient={patient}
      onForgetMe={handleForgetHistory}
      onLogout={handleLogout}
      onOpenAlertsDrawer={() => setAlertsDrawerOpen(true)}
      alertCount={activeAlertCount}
    >
      {toast && (
        <div className="mb-4 rounded-xl bg-[#16243d] text-white px-4 py-2.5 text-xs font-semibold shadow-md">
          {toast}
        </div>
      )}

      {/* Main Grid: Active View + Right Alerts & Memory Panel on xl screens */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={screen === "dashboard" ? "xl:col-span-9" : "xl:col-span-9"}>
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

          {screen === "add-visit" && (
            <AddVisitView
              lang={lang}
              onBack={() => setScreen("dashboard")}
              onVisitSaved={async () => {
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
                await deleteVisit(id);
                await loadWorkspaceData();
                showToast("Visit deleted and memory synchronized.");
              }}
            />
          )}

          {screen === "briefing" && (
            <DoctorBriefingView
              lang={lang}
              onBack={() => setScreen("dashboard")}
            />
          )}

          {(screen === "profile" || screen === "settings") && (
            <ProfileSettingsView
              lang={lang}
              mode={screen}
              patient={patient}
              onToggleLang={handleToggleLang}
              onRefresh={loadWorkspaceData}
              onForgetMe={handleForgetHistory}
            />
          )}
        </div>

        {/* Desktop Right-Hand Alerts & Memory Panel (matches UI mockup) */}
        <div className="hidden xl:block xl:col-span-3 sticky top-20 no-print">
          <AlertsMemoryPanel
            lang={lang}
            patient={patient}
            visits={visits}
            memoryItems={memoryItems}
            onForgetHistory={handleForgetHistory}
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
                patient={patient}
                visits={visits}
                memoryItems={memoryItems}
                onForgetHistory={handleForgetHistory}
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
