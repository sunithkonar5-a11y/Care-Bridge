"use client";

import React from "react";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse motion-reduce:animate-none bg-surface-muted rounded-badge ${className}`}
    />
  );
}

interface AppShellSkeletonProps {
  slowBootMessage?: string | null;
}

export function AppShellSkeleton({ slowBootMessage }: AppShellSkeletonProps) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading CareBridge"
      className="min-h-screen bg-canvas flex"
    >
      {/* Desktop Sidebar Skeleton */}
      <aside
        aria-hidden="true"
        className="hidden md:flex flex-col justify-between shrink-0 w-60 bg-surface border-r border-border sticky top-0 h-screen"
      >
        <div className="flex flex-col min-h-0 flex-1">
          <div className="h-14 px-3.5 border-b border-border flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Skeleton className="w-7 h-7 rounded-control shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-2.5 w-28" />
              </div>
            </div>
            <Skeleton className="w-7 h-7 rounded-badge shrink-0" />
          </div>

          <div className="px-2.5 pt-3 pb-1">
            <Skeleton className="h-[38px] w-full rounded-control" />
          </div>

          <div className="flex-1 px-2.5 py-3 space-y-5">
            <div className="space-y-2">
              <Skeleton className="h-3 w-20 ml-2.5" />
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-2.5 px-2.5 py-2">
                  <Skeleton className="w-4 h-4 rounded-badge shrink-0" />
                  <Skeleton className="h-3.5 flex-1" />
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <Skeleton className="h-3 w-28 ml-2.5" />
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center gap-2.5 px-2.5 py-2">
                  <Skeleton className="w-4 h-4 rounded-badge shrink-0" />
                  <Skeleton className="h-3.5 flex-1" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-2.5 pb-14 border-t border-border bg-surface-subtle/65 space-y-2 shrink-0">
          <div className="rounded-control border border-border bg-surface p-2.5 flex items-center gap-2.5">
            <Skeleton className="w-8 h-8 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5 min-w-0">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-2.5 w-20" />
            </div>
          </div>
          <Skeleton className="h-8 w-full rounded-control" />
          <Skeleton className="h-8 w-full rounded-control" />
        </div>
      </aside>

      {/* Main Column Skeleton */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Bar Skeleton */}
        <header
          aria-hidden="true"
          className="sticky top-0 z-30 h-14 cb-glass-bar border-b border-border px-3 sm:px-6 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Skeleton className="md:hidden w-7 h-7 rounded-control shrink-0" />
            <Skeleton className="h-4 w-24" />
            <span className="hidden md:block h-4 w-px bg-border shrink-0" />
            <Skeleton className="hidden md:block h-3.5 w-28" />
            <Skeleton className="hidden md:block h-5 w-16 rounded-badge" />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="hidden sm:block md:hidden lg:block h-8 w-24 rounded-control" />
            <Skeleton className="h-8 w-20 sm:w-28 rounded-control" />
            <Skeleton className="h-8 w-20 rounded-full" />
            <Skeleton className="md:hidden w-9 h-9 rounded-full shrink-0" />
          </div>
        </header>

        {/* Workspace Canvas Skeleton (Matches DashboardView) */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12 space-y-6">
          <div role="status" aria-live="polite" className={slowBootMessage ? "" : "sr-only"}>
            {slowBootMessage ? (
              <div className="cb-status-info px-4 py-3 text-xs sm:text-sm font-medium">
                {slowBootMessage}
              </div>
            ) : (
              "Loading CareBridge..."
            )}
          </div>

          {/* Editorial Patient Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="h-8 w-64 sm:w-80 rounded-control" />
              <Skeleton className="h-4 w-52" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-10 w-32 rounded-control" />
              <Skeleton className="h-10 w-28 rounded-control" />
            </div>
          </div>

          {/* Pinned 30-Second Doctor Briefing Card */}
          <section className="cb-card overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Skeleton className="w-9 h-9 rounded-control shrink-0" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-56" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-9 w-20 rounded-control" />
                <Skeleton className="h-9 w-24 rounded-control" />
                <Skeleton className="h-9 w-28 rounded-control" />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 bg-surface-subtle border-b border-border flex items-center gap-2">
              <Skeleton className="h-3.5 w-16" />
              <Skeleton className="h-6 w-24 rounded-badge" />
            </div>

            <div className="px-4 sm:px-6 py-5 border-b border-border">
              <BriefingProseSkeleton />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border bg-surface-subtle/40">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="px-4 sm:px-6 py-4 space-y-2.5">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
              ))}
            </div>
          </section>

          {/* Chronological Visit History List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-3.5 w-52" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-24 rounded-badge" />
                <Skeleton className="h-5 w-28 rounded-badge" />
              </div>
            </div>

            <div className="cb-card divide-y divide-border overflow-hidden">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Skeleton className="h-5 w-24 rounded-badge" />
                      <Skeleton className="h-5 w-36 rounded-badge" />
                    </div>
                    <Skeleton className="h-4 w-56 max-w-full" />
                  </div>
                  <Skeleton className="h-4 w-24 shrink-0" />
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>

      {/* Mobile Bottom Nav Skeleton */}
      <nav
        aria-hidden="true"
        className="md:hidden fixed bottom-0 inset-x-0 cb-glass-bar border-t border-border min-h-16 py-1.5 px-4 flex items-center justify-around z-30"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5 min-w-[56px]">
            <Skeleton className="w-5 h-5 rounded-badge" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        ))}
      </nav>
    </div>
  );
}

export function BriefingProseSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading briefing summary" className="space-y-2 max-w-[70ch]">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

export function DoctorBriefingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading doctor briefing" className="cb-card overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Skeleton className="w-10 h-10 rounded-control shrink-0" />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-5 w-20 rounded-badge" />
            </div>
            <Skeleton className="h-3.5 w-52 max-w-full" />
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Skeleton className="h-[38px] w-20 rounded-control" />
          <Skeleton className="h-[38px] w-40 rounded-control" />
        </div>
      </div>

      {/* Allergy Strip */}
      <div className="px-4 sm:px-6 py-3.5 bg-surface-subtle border-b border-border flex items-center gap-2 flex-wrap">
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-6 w-24 rounded-badge" />
      </div>

      {/* Summary Prose */}
      <div className="px-4 sm:px-6 py-5 border-b border-border bg-surface space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-44 hidden sm:block" />
        </div>
        <div className="space-y-2 max-w-[68ch]">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>

      {/* 2-Column Hairline Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border bg-surface">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="p-4 sm:p-6 space-y-2.5">
            <Skeleton className="h-3 w-32 mb-3" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>
        ))}
      </div>

      {/* Footer Note */}
      <div className="px-4 sm:px-6 py-3 bg-surface-subtle border-t border-border flex justify-center">
        <Skeleton className="h-3 w-3/4 max-w-md" />
      </div>
    </div>
  );
}

export function VisitHistorySkeleton({ count = 3 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading visit history" className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-8 w-44 rounded-control" />
          <Skeleton className="h-4 w-60 max-w-full" />
        </div>
        <Skeleton className="h-10 w-32 rounded-control" />
      </div>

      {/* Summary Bar */}
      <div className="cb-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-24 rounded-badge" />
          <Skeleton className="h-6 w-28 rounded-badge" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-24 rounded-badge" />
          <Skeleton className="h-5 w-32 rounded-badge" />
        </div>
      </div>

      {/* Timeline Cards */}
      <div className="relative pl-5 sm:pl-6 space-y-4">
        <div
          aria-hidden="true"
          className="absolute left-[11px] sm:left-[13px] top-4 bottom-4 w-0.5 bg-border"
        />
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="relative">
            <span
              aria-hidden="true"
              className="absolute -left-5 sm:-left-6 top-5 w-6 h-6 rounded-full border-4 border-canvas bg-surface-muted animate-pulse motion-reduce:animate-none"
            />
            <div className="cb-card overflow-hidden">
              <div className="px-4 sm:px-5 py-3 bg-surface-subtle/85 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-6 w-28 rounded-full" />
                  <Skeleton className="h-6 w-36 rounded-badge" />
                </div>
                <Skeleton className="h-5 w-24 rounded-badge" />
              </div>
              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0">
                    <Skeleton className="h-5 w-60 max-w-full" />
                    <Skeleton className="h-3.5 w-36" />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Skeleton className="h-9 w-20 rounded-control" />
                    <Skeleton className="h-9 w-28 rounded-control" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MemoryListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <ul
      aria-busy="true"
      aria-label="Loading saved health memories"
      className="divide-y divide-border border-t border-b border-border"
    >
      {Array.from({ length: count }).map((_, i) => (
        <li key={i} className="py-3.5 px-1 flex items-start gap-3 min-w-0">
          <Skeleton className="w-4 h-4 rounded-full shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={`h-4 ${i === count - 1 ? "w-3/4" : "w-11/12"}`} />
            <Skeleton className="h-3 w-48 max-w-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function AlertsSafetySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Checking safety alerts"
      className="cb-card-subtle p-3.5 space-y-2"
    >
      <div className="flex items-center gap-2">
        <Skeleton className="h-4 w-16 rounded-badge" />
        <Skeleton className="h-4 w-28" />
      </div>
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-3.5 w-2/3" />
    </div>
  );
}

export function AlertsMemoryRowsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ul
      aria-busy="true"
      aria-label="Loading memory notes"
      className="space-y-2.5"
    >
      {Array.from({ length: count }).map((_, i) => (
        <li key={i} className="flex items-start gap-2 min-w-0">
          <Skeleton className="w-4 h-4 rounded-full shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1.5 min-w-0">
            <Skeleton className={`h-3.5 ${i % 2 === 0 ? "w-full" : "w-5/6"}`} />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function HospitalDiscoverySkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading hospital directory" className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-8 w-52 rounded-control" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>

      <div className="cb-card p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-10 w-full rounded-control" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-14" />
            <Skeleton className="h-10 w-full rounded-control" />
          </div>
        </div>
        <Skeleton className="h-10 w-full rounded-control" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="cb-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-16 rounded-badge" />
              <Skeleton className="h-5 w-20 rounded-badge" />
            </div>
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-3.5 w-3/5" />
            <div className="pt-2.5 border-t border-border flex justify-end">
              <Skeleton className="h-9 w-32 rounded-control" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AddVisitSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading visit form" className="space-y-4">
      {!compact && (
        <div className="space-y-2">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-8 w-44 rounded-control" />
          <Skeleton className="h-4 w-60 max-w-full" />
        </div>
      )}

      <div className={compact ? "space-y-4" : "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"}>
        <div className={compact ? "cb-card p-4 space-y-3" : "lg:col-span-5 cb-card p-5 space-y-4"}>
          <div className="space-y-2">
            <Skeleton className="h-5 w-28 rounded-badge" />
            <Skeleton className="h-5 w-48" />
          </div>
          <Skeleton className="h-32 w-full rounded-control" />
        </div>

        <div className={compact ? "cb-card p-4 sm:p-5 space-y-4" : "lg:col-span-7 cb-card p-5 sm:p-6 space-y-4"}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-10 w-full rounded-control" />
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-10 w-full rounded-control" />
            </div>
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-10 w-full rounded-control" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Skeleton className="h-11 w-full rounded-control" />
            <Skeleton className="h-11 w-full rounded-control" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function PrescriptionVerifyModalSkeleton() {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label="Loading prescription verification"
      className="fixed inset-0 z-50 cb-backdrop bg-ink/60 flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="bg-surface w-full max-w-6xl rounded-card border border-border shadow-elevated overflow-hidden h-[92dvh] lg:h-[88dvh] flex flex-col">
        <div className="bg-ink px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="space-y-2 flex-1 min-w-0">
            <div className="h-5 w-60 max-w-full rounded-badge bg-white/15 animate-pulse motion-reduce:animate-none" />
            <div className="h-3 w-80 max-w-full rounded-badge bg-white/10 animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="w-10 h-10 rounded-badge bg-white/10 animate-pulse motion-reduce:animate-none shrink-0" />
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-5 bg-surface-subtle border-b lg:border-b-0 lg:border-r border-border p-4 sm:p-5 space-y-4">
            <Skeleton className="h-64 w-full rounded-control" />
            <Skeleton className="h-36 w-full rounded-control" />
          </div>
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-10 w-full rounded-control" />
                </div>
              ))}
            </div>
            <Skeleton className="h-28 w-full rounded-control" />
            <Skeleton className="h-20 w-full rounded-control" />
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-border bg-surface-subtle flex items-center justify-end gap-3 shrink-0">
          <Skeleton className="h-11 w-24 rounded-control" />
          <Skeleton className="h-11 w-44 rounded-control" />
        </div>
      </div>
    </div>
  );
}

export function VoiceAssistantSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading voice assistant" className="space-y-4">
      {/* Status bar + language toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-6 w-28 rounded-full" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-32 rounded-control" />
          <Skeleton className="h-8 w-20 rounded-control" />
        </div>
      </div>

      {/* Microphone control card */}
      <div className="cb-card-subtle p-4 flex flex-col sm:flex-row items-center gap-4">
        <Skeleton className="w-14 h-14 rounded-full shrink-0" />
        <div className="flex-1 w-full space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-9 w-full rounded-control" />
          <Skeleton className="h-8 w-32 rounded-control" />
        </div>
      </div>

      {/* Transcript input */}
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-52 max-w-full" />
        <Skeleton className="h-[72px] w-full rounded-control" />
        <Skeleton className="h-9 w-36 rounded-control" />
      </div>

      {/* Quick prompt chips */}
      <div className="space-y-2">
        <Skeleton className="h-3 w-20" />
        <div className="flex flex-wrap gap-1.5">
          <Skeleton className="h-7 w-48 rounded-control" />
          <Skeleton className="h-7 w-40 rounded-control" />
          <Skeleton className="h-7 w-32 rounded-control" />
        </div>
      </div>
    </div>
  );
}
