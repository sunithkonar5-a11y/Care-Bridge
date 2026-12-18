"use client";

import React, { useEffect } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "caution" | "danger";
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "caution",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const isDanger = tone === "danger";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cb-confirm-modal-title"
      aria-describedby="cb-confirm-modal-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onCancel();
        }
      }}
      className="fixed inset-0 z-50 cb-backdrop bg-ink/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-surface cb-modal-panel w-full max-w-md rounded-card border border-border shadow-elevated overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-border bg-surface-subtle flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-control border flex items-center justify-center shrink-0 mt-0.5 ${
                isDanger
                  ? "bg-allergy-bg border-allergy-border text-allergy-accent"
                  : "bg-caution-bg border-caution-border text-caution-accent"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h2
              id="cb-confirm-modal-title"
              className="text-base font-bold text-ink leading-snug pt-1"
            >
              {title}
            </h2>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="cb-interactive min-w-[40px] min-h-[40px] -mr-1 -mt-1 flex items-center justify-center rounded-badge text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-5 py-4">
          <p
            id="cb-confirm-modal-desc"
            className="text-sm text-ink-secondary leading-relaxed"
          >
            {description}
          </p>
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-t border-border bg-surface-subtle flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="cb-btn-secondary min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onConfirm()}
            className={`cb-interactive inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-control text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-55 ${
              isDanger
                ? "bg-allergy-accent hover:bg-allergy-text"
                : "bg-caution-badge hover:bg-caution-text"
            }`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
