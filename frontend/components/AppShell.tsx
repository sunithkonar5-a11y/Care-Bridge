"use client";

import React, { useState } from "react";
import {
  Bell,
  Brain,
  Building2,
  CalendarDays,
  ClipboardList,
  Home,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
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
  alertCount,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isVisitsTab = activeScreen === "visits" || activeScreen === "briefing";
  const isProfileTab = activeScreen === "profile" || activeScreen === "settings";
  const isDashboardTab = activeScreen === "dashboard" || activeScreen === "add-visit";

  const avatarInitial = (patient.name?.replace(/^Mr\.\s*/i, "")[0] || "S").toUpperCase();

  return (
    <div className="min-h-screen bg-[#f4f7fc] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#e3ebf6] h-16 px-4 lg:px-6 flex items-center justify-between no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <CareBridgeLogoMark className="w-8 h-8" />
            <span className="text-[19px] font-bold tracking-tight text-[#16243d]">
              CareBridge
            </span>
          </button>
        </div>

        {/* Center Top Tabs (Desktop) */}
        <nav className="hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              isDashboardTab
                ? "bg-[#eef4ff] text-[#1a56db]"
                : "text-[#4a5c78] hover:bg-[#f4f7fc]"
            }`}
          >
            <Home className="w-4 h-4" />
            <span>{t(lang, "navDashboard")}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("hospitals")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              activeScreen === "hospitals"
                ? "bg-[#eef4ff] text-[#1a56db]"
                : "text-[#4a5c78] hover:bg-[#f4f7fc]"
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>{t(lang, "navHospitals")}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("visits")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              isVisitsTab
                ? "bg-[#eef4ff] text-[#1a56db]"
                : "text-[#4a5c78] hover:bg-[#f4f7fc]"
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>{t(lang, "navVisits")}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("profile")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              isProfileTab
                ? "bg-[#eef4ff] text-[#1a56db]"
                : "text-[#4a5c78] hover:bg-[#f4f7fc]"
            }`}
          >
            <User className="w-4 h-4" />
            <span>{t(lang, "navProfile")}</span>
          </button>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleLang}
            className="px-3 py-1.5 rounded-xl border border-[#d6e2f2] bg-[#fafcff] hover:bg-[#eef4ff] text-xs font-semibold text-[#16243d] transition cursor-pointer"
          >
            {lang === "en" ? "বাংলা | EN" : "EN | বাংলা"}
          </button>

          <button
            type="button"
            onClick={onOpenAlertsDrawer}
            aria-label="Alerts & Memory"
            className="relative xl:hidden p-2 rounded-xl border border-[#e3ebf6] hover:bg-[#f4f7fc] text-[#4a5c78] cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {alertCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#ea580c] text-white text-[10px] font-bold flex items-center justify-center">
                {alertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate("profile")}
            title={patient.name}
            className="w-9 h-9 rounded-full bg-[#1e40af] text-white font-bold text-sm flex items-center justify-center shadow-sm cursor-pointer"
          >
            {avatarInitial}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="md:hidden p-2 rounded-xl text-[#16243d] hover:bg-[#f4f7fc] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-down Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-[#e3ebf6] px-4 py-3 space-y-1.5 z-20 no-print">
          <button
            type="button"
            onClick={() => {
              onNavigate("add-visit");
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-[#1a56db] bg-[#eef4ff]"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t(lang, "sideAddVisit")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate("hospitals");
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#16243d] hover:bg-[#f4f7fc]"
          >
            <Building2 className="w-4 h-4" />
            <span>{t(lang, "sideHospitals")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate("briefing");
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#16243d] hover:bg-[#f4f7fc]"
          >
            <ClipboardList className="w-4 h-4" />
            <span>{t(lang, "doctorBriefingTitle")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate("memory");
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#16243d] hover:bg-[#f4f7fc]"
          >
            <Brain className="w-4 h-4" />
            <span>{t(lang, "sideMemory")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate("settings");
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#16243d] hover:bg-[#f4f7fc]"
          >
            <Settings className="w-4 h-4" />
            <span>{t(lang, "sideSettings")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLogout();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#5a6b84] hover:bg-[#f4f7fc]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      )}

      {/* Body Layout: Sidebar + Main */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex gap-6 px-4 lg:px-6 py-5 pb-24 md:pb-8">
        {/* Desktop Left Sidebar */}
        <aside className="hidden md:flex flex-col justify-between w-56 shrink-0 bg-white rounded-2xl border border-[#e3ebf6] shadow-[0_4px_20px_rgba(16,38,78,0.03)] p-3 h-[calc(100vh-104px)] sticky top-20 no-print">
          <div className="space-y-1">
            <SidebarItem
              icon={<Home className="w-4 h-4" />}
              label={t(lang, "navDashboard")}
              active={activeScreen === "dashboard"}
              onClick={() => onNavigate("dashboard")}
            />
            <SidebarItem
              icon={<PlusCircle className="w-4 h-4" />}
              label={t(lang, "sideAddVisit")}
              active={activeScreen === "add-visit"}
              onClick={() => onNavigate("add-visit")}
            />
            <SidebarItem
              icon={<Building2 className="w-4 h-4" />}
              label={t(lang, "sideHospitals")}
              active={activeScreen === "hospitals"}
              onClick={() => onNavigate("hospitals")}
            />
            <SidebarItem
              icon={<ClipboardList className="w-4 h-4" />}
              label={t(lang, "sideVisitHistory")}
              active={activeScreen === "visits" || activeScreen === "briefing"}
              onClick={() => onNavigate("visits")}
            />
            <SidebarItem
              icon={<Brain className="w-4 h-4" />}
              label={t(lang, "sideMemory")}
              active={activeScreen === "memory"}
              onClick={() => onNavigate("memory")}
            />
            <SidebarItem
              icon={<User className="w-4 h-4" />}
              label={t(lang, "navProfile")}
              active={activeScreen === "profile"}
              onClick={() => onNavigate("profile")}
            />
            <SidebarItem
              icon={<Settings className="w-4 h-4" />}
              label={t(lang, "sideSettings")}
              active={activeScreen === "settings"}
              onClick={() => onNavigate("settings")}
            />
          </div>

          <div className="pt-3 border-t border-[#edf2fa] space-y-1">
            <button
              type="button"
              onClick={onForgetMe}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#dc2626] hover:bg-[#fef2f2] transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t(lang, "forgetMe")}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-medium text-[#64748b] hover:bg-[#f4f7fc] transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content Slot */}
        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Mobile Bottom Tab Navigation (matches mobile mockup) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#e3ebf6] h-16 px-6 flex items-center justify-around z-30 no-print">
        <button
          type="button"
          onClick={() => onNavigate("dashboard")}
          className={`flex flex-col items-center gap-1 text-xs font-semibold ${
            isDashboardTab ? "text-[#1a56db]" : "text-[#64748b]"
          }`}
        >
          <Home className="w-5 h-5" />
          <span>{t(lang, "navHome")}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate("hospitals")}
          className={`flex flex-col items-center gap-1 text-xs font-semibold ${
            activeScreen === "hospitals" ? "text-[#1a56db]" : "text-[#64748b]"
          }`}
        >
          <Building2 className="w-5 h-5" />
          <span>{t(lang, "navHospitals")}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate("visits")}
          className={`flex flex-col items-center gap-1 text-xs font-semibold ${
            isVisitsTab ? "text-[#1a56db]" : "text-[#64748b]"
          }`}
        >
          <CalendarDays className="w-5 h-5" />
          <span>{t(lang, "navVisits")}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate("profile")}
          className={`flex flex-col items-center gap-1 text-xs font-semibold ${
            isProfileTab ? "text-[#1a56db]" : "text-[#64748b]"
          }`}
        >
          <User className="w-5 h-5" />
          <span>{t(lang, "navProfile")}</span>
        </button>
      </nav>
    </div>
  );
}

function SidebarItem({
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
      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
        active
          ? "bg-[#eef4ff] text-[#1a56db]"
          : "text-[#334155] hover:bg-[#f4f7fc]"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
