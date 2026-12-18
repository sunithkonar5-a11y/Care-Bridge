"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Bell,
  Brain,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Home,
  LogOut,
  Menu,
  Mic,
  Plus,
  PlusCircle,
  Settings,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { CareBridgeLogoMark } from "./BrandLogo";
import { t } from "@/lib/i18n";
import { AppScreen, Language, PatientProfile } from "@/types/carebridge";

interface AppShellProps {
  lang: Language;
  onToggleLang: () => void;
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  patient: PatientProfile;
  onForgetMe: () => void;
  onLogout: () => void;
  onOpenAlertsDrawer: () => void;
  onOpenAddVisitDrawer?: () => void;
  onOpenVoiceDrawer?: () => void;
  alertCount: number;
  children: React.ReactNode;
}

export function AppShell({
  lang,
  onToggleLang,
  activeScreen,
  onNavigate,
  patient,
  onForgetMe,
  onLogout,
  onOpenAlertsDrawer,
  onOpenAddVisitDrawer,
  onOpenVoiceDrawer,
  alertCount,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const isVisitsTab = activeScreen === "visits" || activeScreen === "briefing";
  const isProfileTab = activeScreen === "profile" || activeScreen === "settings";
  const isDashboardTab = activeScreen === "dashboard" || activeScreen === "add-visit";

  const avatarInitial = (patient.name?.replace(/^Mr\.\s*/i, "")[0] || "S").toUpperCase();
  const activeAllergies = patient.allergies?.filter((a) => a.status === "active") ?? [];

  const screenLabel: Record<AppScreen, string> = {
    dashboard: t(lang, "navDashboard"),
    hospitals: t(lang, "sideHospitals"),
    "add-visit": t(lang, "sideAddVisit"),
    visits: t(lang, "sideVisitHistory"),
    briefing: t(lang, "doctorBriefingTitle"),
    memory: t(lang, "sideMemory"),
    profile: t(lang, "navProfile"),
    settings: t(lang, "sideSettings"),
  };

  const handleAddVisitClick = () => {
    if (onOpenAddVisitDrawer) {
      onOpenAddVisitDrawer();
    } else {
      onNavigate("add-visit");
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex">
      {/* Desktop Editorial Sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={`hidden md:flex flex-col justify-between shrink-0 bg-surface border-r border-border sticky top-0 h-screen transition-[width] duration-200 ease-out no-print ${
          sidebarCollapsed ? "w-[72px]" : "w-60"
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Header + Collapse Toggle */}
          <div className="h-14 px-3.5 border-b border-border flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("dashboard")}
              className="cb-interactive flex items-center gap-2.5 min-w-0 cursor-pointer rounded-control px-1 py-1"
              title="CareBridge"
            >
              <CareBridgeLogoMark className="w-7 h-7 shrink-0" />
              {!sidebarCollapsed && (
                <div className="min-w-0 text-left">
                  <span className="block text-[15px] font-bold tracking-tight text-ink leading-none">
                    CareBridge
                  </span>
                  <span className="block text-[11px] font-medium text-clinical-teal mt-0.5">
                    Personal Care Record
                  </span>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="cb-interactive w-7 h-7 rounded-badge border border-border bg-surface-subtle hover:bg-surface-muted text-ink-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Primary Quick Action inside Sidebar */}
          <div className="px-2.5 pt-3 pb-1">
            <button
              type="button"
              onClick={handleAddVisitClick}
              title={t(lang, "sideAddVisit")}
              className={`cb-btn-primary w-full min-h-[38px] text-xs shadow-xs ${
                sidebarCollapsed ? "px-0" : "px-3"
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">{t(lang, "sideAddVisit")}</span>}
            </button>
          </div>

          {/* Navigation Groups */}
          <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
            <div className="space-y-0.5">
              {!sidebarCollapsed && (
                <p className="px-2.5 pb-1.5 text-[11px] font-semibold text-ink-muted">
                  Patient Chart
                </p>
              )}
              <SidebarItem
                icon={<Home className="w-4 h-4" />}
                label={t(lang, "navDashboard")}
                active={activeScreen === "dashboard"}
                collapsed={sidebarCollapsed}
                onClick={() => onNavigate("dashboard")}
              />
              <SidebarItem
                icon={<ClipboardList className="w-4 h-4" />}
                label={t(lang, "sideVisitHistory")}
                active={activeScreen === "visits"}
                collapsed={sidebarCollapsed}
                onClick={() => onNavigate("visits")}
              />
              <SidebarItem
                icon={<Sparkles className="w-4 h-4" />}
                label={t(lang, "doctorBriefingTitle")}
                active={activeScreen === "briefing"}
                collapsed={sidebarCollapsed}
                onClick={() => onNavigate("briefing")}
              />
              <SidebarItem
                icon={<Building2 className="w-4 h-4" />}
                label={t(lang, "sideHospitals")}
                active={activeScreen === "hospitals"}
                collapsed={sidebarCollapsed}
                onClick={() => onNavigate("hospitals")}
              />
            </div>

            <div className="space-y-0.5">
              {!sidebarCollapsed && (
                <p className="px-2.5 pb-1.5 text-[11px] font-semibold text-ink-muted">
                  Memory &amp; Controls
                </p>
              )}
              <SidebarItem
                icon={<Brain className="w-4 h-4" />}
                label={t(lang, "sideMemory")}
                active={activeScreen === "memory"}
                collapsed={sidebarCollapsed}
                onClick={() => onNavigate("memory")}
              />
              <SidebarItem
                icon={<User className="w-4 h-4" />}
                label={t(lang, "navProfile")}
                active={activeScreen === "profile"}
                collapsed={sidebarCollapsed}
                onClick={() => onNavigate("profile")}
              />
              <SidebarItem
                icon={<Settings className="w-4 h-4" />}
                label={t(lang, "sideSettings")}
                active={activeScreen === "settings"}
                collapsed={sidebarCollapsed}
                onClick={() => onNavigate("settings")}
              />
            </div>
          </div>
        </div>

        {/* Bottom Patient Context + Privacy Actions */}
        <div className="p-2.5 pb-14 border-t border-border bg-surface-subtle/65 space-y-1 shrink-0">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => onNavigate("profile")}
              className="cb-interactive w-full rounded-control border border-border bg-surface p-2.5 flex items-center gap-2.5 text-left hover:border-border-strong cursor-pointer mb-1"
            >
              <div className="w-8 h-8 rounded-full bg-clinical-blue text-white text-xs font-bold flex items-center justify-center shrink-0">
                {avatarInitial}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-ink truncate">{patient.name}</p>
                <p className="cb-data text-[11px] text-ink-muted truncate">
                  {patient.patient_code}
                  {patient.blood_group ? ` · ${patient.blood_group}` : ""}
                </p>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={onForgetMe}
            title={t(lang, "forgetMe")}
            className={`cb-interactive w-full flex items-center gap-2.5 px-2.5 py-2 rounded-control text-xs font-semibold text-allergy-text hover:bg-allergy-bg cursor-pointer ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">{t(lang, "forgetMe")}</span>}
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Sign Out"
            className={`cb-interactive w-full flex items-center gap-2.5 px-2.5 py-2 rounded-control text-xs font-semibold text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Column: Sticky Top Bar + Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Editorial Top Bar */}
        <header className="sticky top-0 z-30 h-14 cb-glass-bar border-b border-border px-3 sm:px-6 flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate("dashboard")}
              className="md:hidden cb-interactive flex items-center gap-1.5 cursor-pointer shrink min-w-0 rounded-control py-1"
            >
              <CareBridgeLogoMark className="w-7 h-7 shrink-0" />
              <span className="text-[15px] font-bold tracking-tight text-ink truncate">
                CareBridge
              </span>
            </button>

            <div className="hidden md:flex items-center gap-2.5 min-w-0">
              <span className="text-sm font-bold text-ink truncate">
                {screenLabel[activeScreen]}
              </span>
              <span className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-medium text-ink-secondary truncate">
                  {patient.name}
                </span>
                <span className="cb-data cb-badge px-2 py-0.5 bg-surface-subtle border border-border text-[11px] text-ink-muted shrink-0">
                  {patient.patient_code}
                </span>
                {patient.blood_group && (
                  <span className="hidden lg:inline-flex cb-data cb-badge px-2 py-0.5 bg-clinical-teal-soft border border-clinical-teal-border text-clinical-teal-ink shrink-0">
                    {patient.blood_group}
                  </span>
                )}
                {activeAllergies.length > 0 && (
                  <button
                    type="button"
                    onClick={onOpenAlertsDrawer}
                    className="hidden lg:inline-flex cb-interactive cb-badge px-2 py-0.5 bg-allergy-pill border border-allergy-border text-allergy-text cursor-pointer shrink-0"
                  >
                    <AlertTriangle className="w-3 h-3 text-allergy-accent" />
                    <span className="cb-num">
                      {activeAllergies.length} {t(lang, "allergyLabel")}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Quick Action: Multilingual Voice Assistant */}
            {onOpenVoiceDrawer && (
              <button
                type="button"
                onClick={onOpenVoiceDrawer}
                aria-label={t(lang, "voiceAssistantOpenBtn")}
                className="cb-interactive h-9 sm:h-8 px-2.5 rounded-control border border-clinical-teal-border bg-clinical-teal-soft text-clinical-teal hover:bg-clinical-teal-soft/80 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">{t(lang, "voiceAssistantOpenBtn")}</span>
              </button>
            )}

            {/* Quick Action: Add Visit / Scan Rx */}
            <button
              type="button"
              onClick={handleAddVisitClick}
              className="hidden sm:inline-flex md:hidden lg:inline-flex cb-btn-primary h-8 px-3 text-xs shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, "sideAddVisit")}</span>
            </button>

            {/* Alerts & Memory Slide-Over Trigger */}
            <button
              type="button"
              onClick={onOpenAlertsDrawer}
              aria-label={`${t(lang, "alertsAndMemory")}${alertCount > 0 ? ` (${alertCount})` : ""}`}
              className={`cb-interactive relative h-9 sm:h-8 px-2 sm:px-2.5 rounded-control border inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                alertCount > 0
                  ? "border-allergy-border bg-allergy-bg text-allergy-text hover:bg-allergy-pill"
                  : "border-border-strong sm:border-border bg-surface-subtle text-ink-secondary hover:bg-surface-muted"
              }`}
            >
              <Bell className={`w-3.5 h-3.5 ${alertCount > 0 ? "text-allergy-accent" : ""}`} />
              <span className="hidden lg:inline">{t(lang, "alertsAndMemory")}</span>
              {alertCount > 0 && (
                <span className="cb-data px-1.5 py-0.5 rounded-full bg-allergy-accent text-white text-[11px] leading-none font-bold">
                  {alertCount}
                </span>
              )}
            </button>

            {/* EN | বাংলা Segmented Switcher */}
            <button
              type="button"
              onClick={onToggleLang}
              aria-label={lang === "en" ? "Switch language to Bengali" : "Switch language to English"}
              className="cb-interactive h-9 sm:h-8 p-0.5 rounded-full border border-border-strong bg-surface-subtle inline-flex items-center text-[11px] font-bold cursor-pointer"
            >
              <span
                className={`px-2 py-0.5 rounded-full transition-colors ${
                  lang === "en"
                    ? "bg-surface text-clinical-blue shadow-xs"
                    : "text-ink-muted"
                }`}
              >
                EN
              </span>
              <span
                className={`px-2 py-0.5 rounded-full transition-colors ${
                  lang === "bn"
                    ? "bg-surface text-clinical-blue shadow-xs"
                    : "text-ink-muted"
                }`}
              >
                বাংলা
              </span>
            </button>

            {/* Mobile Avatar + Menu */}
            <button
              type="button"
              onClick={() => onNavigate("profile")}
              title={patient.name}
              aria-label={`Profile: ${patient.name}`}
              className="cb-interactive md:hidden w-9 h-9 rounded-full bg-clinical-blue text-white font-bold text-xs flex items-center justify-center cursor-pointer"
            >
              {avatarInitial}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              aria-expanded={mobileMenuOpen}
              className="cb-interactive md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-control text-ink hover:bg-surface-subtle cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </header>

        {/* Mobile Slide-down Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden cb-alert-enter bg-surface border-b border-border px-4 py-3 space-y-1.5 z-20 max-h-[calc(100dvh-3.5rem)] overflow-y-auto shadow-elevated no-print">
            <div className="px-3 py-2 rounded-control bg-surface-subtle border border-border flex items-center justify-between gap-2 mb-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink truncate">{patient.name}</p>
                <p className="cb-data text-[11px] text-ink-muted">
                  {patient.patient_code}
                  {patient.blood_group ? ` · ${patient.blood_group}` : ""}
                </p>
              </div>
              {activeAllergies.length > 0 && (
                <span className="cb-badge px-2 py-0.5 bg-allergy-pill border border-allergy-border text-allergy-text shrink-0">
                  {activeAllergies.length} {t(lang, "allergyLabel")}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                handleAddVisitClick();
              }}
              className="cb-interactive w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-control text-sm font-semibold text-clinical-blue bg-clinical-blue-soft cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{t(lang, "sideAddVisit")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate("briefing");
                setMobileMenuOpen(false);
              }}
              className="cb-interactive w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-control text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-clinical-teal" />
              <span>{t(lang, "doctorBriefingTitle")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate("hospitals");
                setMobileMenuOpen(false);
              }}
              className="cb-interactive w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-control text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <Building2 className="w-4 h-4 text-clinical-blue" />
              <span>{t(lang, "sideHospitals")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate("memory");
                setMobileMenuOpen(false);
              }}
              className="cb-interactive w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-control text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <Brain className="w-4 h-4 text-clinical-teal" />
              <span>{t(lang, "sideMemory")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate("settings");
                setMobileMenuOpen(false);
              }}
              className="cb-interactive w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-control text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <Settings className="w-4 h-4 text-ink-muted" />
              <span>{t(lang, "sideSettings")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onLogout();
                setMobileMenuOpen(false);
              }}
              className="cb-interactive w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-control text-sm font-medium text-ink-secondary hover:bg-surface-subtle cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        )}

        {/* Editorial Workspace Canvas */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 cb-glass-bar border-t border-border min-h-16 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] px-2 sm:px-4 flex items-center justify-around z-30 no-print"
      >
        <MobileBottomTab
          icon={<Home className="w-5 h-5" />}
          label={t(lang, "navHome")}
          active={isDashboardTab}
          onClick={() => onNavigate("dashboard")}
        />
        <MobileBottomTab
          icon={<Building2 className="w-5 h-5" />}
          label={t(lang, "navHospitals")}
          active={activeScreen === "hospitals"}
          onClick={() => onNavigate("hospitals")}
        />
        <MobileBottomTab
          icon={<CalendarDays className="w-5 h-5" />}
          label={t(lang, "navVisits")}
          active={isVisitsTab}
          onClick={() => onNavigate("visits")}
        />
        <MobileBottomTab
          icon={<User className="w-5 h-5" />}
          label={t(lang, "navProfile")}
          active={isProfileTab}
          onClick={() => onNavigate("profile")}
        />
      </nav>
    </div>
  );
}

function SidebarItem({
  icon,
  label,
  active,
  collapsed,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={`cb-interactive w-full flex items-center gap-2.5 px-2.5 py-2 rounded-control text-[13px] font-medium cursor-pointer text-left border ${
        collapsed ? "justify-center" : ""
      } ${
        active
          ? "bg-surface-subtle text-ink font-semibold border-border shadow-[0_1px_2px_rgba(24,24,27,0.03)]"
          : "text-ink-secondary hover:bg-surface-subtle/60 hover:text-ink border-transparent"
      }`}
    >
      <span className={`shrink-0 ${active ? "text-clinical-blue" : "text-ink-muted"}`}>
        {icon}
      </span>
      {!collapsed && <span className="truncate leading-snug">{label}</span>}
    </button>
  );
}

function MobileBottomTab({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`cb-interactive min-w-[64px] min-h-[44px] px-2 py-1 flex flex-col items-center justify-center gap-1 text-xs font-semibold rounded-control cursor-pointer ${
        active ? "text-clinical-blue" : "text-ink-muted"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
