"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useVoiceRecognition } from "@/hooks/useVoiceRecognition";
import { t } from "@/lib/i18n";
import {
  confirmVoiceAction,
  sendVoiceAssistantMessage,
} from "@/services/api";
import {
  AppScreen,
  Language,
  VoiceAssistantResponse,
  VoiceConversationTurn,
  VoiceProposedAction,
} from "@/types/carebridge";

type PanelState =
  | "idle"
  | "requesting_permission"
  | "recording"
  | "uploading"
  | "processing"
  | "responding"
  | "error";

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

interface VoiceAssistantPanelProps {
  lang: Language;
  onClose: () => void;
  onDataChanged: () => Promise<void> | void;
  onNavigateScreen: (screen: AppScreen) => void;
}

const SAMPLE_PROMPTS: Record<Language, string[]> = {
  en: [
    "What do you remember about my previous visit?",
    "I have a penicillin allergy. I also had a blood test.",
    "Show my allergies.",
    "Prepare my doctor briefing.",
  ],
  bn: [
    "আমার আগের হাসপাতালের তথ্য বলো।",
    "আমি আগে কোন ওষুধ খেয়েছিলাম?",
    "আমার পেনিসিলিন অ্যালার্জি আছে এবং রক্ত পরীক্ষা করিয়েছি।",
    "ডাক্তার ব্রিফিং তৈরি করো।",
  ],
};

export default function VoiceAssistantPanel({
  lang,
  onClose,
  onDataChanged,
  onNavigateScreen,
}: VoiceAssistantPanelProps) {
  const [voiceLang, setVoiceLang] = useState<Language>(lang);
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [response, setResponse] = useState<VoiceAssistantResponse | null>(null);
  const [context, setContext] = useState<Record<string, unknown> | null>(null);
  const [history, setHistory] = useState<VoiceConversationTurn[]>([]);
  const [draftAction, setDraftAction] = useState<VoiceProposedAction | null>(null);
  const [draftHospital, setDraftHospital] = useState("");
  const [draftDiagnosis, setDraftDiagnosis] = useState("");

  useEffect(() => {
    setVoiceLang(lang);
  }, [lang]);

  const {
    isSupported: sttSupported,
    status: recorderStatus,
    isListening,
    isRequestingPermission,
    isUploading,
    recordingSeconds,
    transcript,
    setTranscript,
    errorType: sttError,
    errorMessage: sttErrorDetail,
    clearError: clearSttError,
    audioLevels,
    startListening,
    stopListening,
  } = useVoiceRecognition(voiceLang);

  const {
    isSupported: ttsSupported,
    isSpeaking,
    muted,
    hasBengaliVoice,
    availabilityIssue,
    speak,
    stop: stopAudio,
    toggleMute,
    clearIssue: clearTtsIssue,
  } = useSpeechSynthesis();

  let panelState: PanelState = "idle";
  if (isRequestingPermission) panelState = "requesting_permission";
  else if (isListening) panelState = "recording";
  else if (isUploading) panelState = "uploading";
  else if (submitting || confirming) panelState = "processing";
  else if (apiError || sttError || recorderStatus === "error") panelState = "error";
  else if (response) panelState = "responding";

  const getRecognitionErrorMessage = () => {
    if (!sttError) return null;
    if (sttError === "permission_denied") return t(voiceLang, "voicePermissionDenied");
    if (sttError === "empty_speech") return t(voiceLang, "voiceEmptySpeech");
    if (sttError === "unsupported") return t(voiceLang, "voiceUnsupportedBrowser");
    if (sttError === "unsupported_mime") return t(voiceLang, "voiceUnsupportedMime");
    if (sttError === "upload_failed" && sttErrorDetail) return sttErrorDetail;
    return t(voiceLang, "voiceRecordingError");
  };

  const handleToggleMic = async () => {
    setApiError(null);
    setStatusMessage(null);
    clearSttError();
    if (isListening) {
      stopListening();
    } else {
      stopAudio();
      await startListening();
    }
  };

  const handleSubmitMessage = async (overrideText?: string) => {
    const message = (overrideText ?? transcript).trim();
    if (!message) {
      setApiError(t(voiceLang, "voiceEmptySpeech"));
      return;
    }

    if (isListening) stopListening();
    setSubmitting(true);
    setApiError(null);
    setStatusMessage(null);
    clearSttError();
    clearTtsIssue();

    try {
      const res = await sendVoiceAssistantMessage({
        message,
        language: voiceLang,
        context,
        history: history.slice(-6),
      });
      setResponse(res);
      setContext(res.next_context ?? null);
      setHistory((prev) => [
        ...prev,
        { role: "user", text: message },
        { role: "assistant", text: res.reply_text },
      ]);

      if (res.requires_confirmation && res.proposed_action) {
        setDraftAction(res.proposed_action);
        setDraftHospital(res.proposed_action.hospital_name || "");
        setDraftDiagnosis(res.proposed_action.diagnosis || "");
      } else {
        setDraftAction(null);
      }

      if (res.navigation_target && res.intent === "navigation") {
        onNavigateScreen(res.navigation_target);
      }

      if (!muted && res.reply_text) {
        speak(res.reply_text, voiceLang);
      }
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : voiceLang === "bn"
          ? "সহায়কের সাথে সংযোগ ব্যর্থ হয়েছে।"
          : "Could not reach the voice assistant endpoint."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAction = async (confirmed: boolean) => {
    if (!draftAction) return;
    setConfirming(true);
    setApiError(null);
    try {
      const res = await confirmVoiceAction({
        confirmed,
        action_type: draftAction.action_type,
        language: voiceLang,
        hospital_name: draftHospital.trim() || draftAction.hospital_name || null,
        visit_date: draftAction.visit_date || null,
        diagnosis: draftDiagnosis.trim() || draftAction.diagnosis || null,
        allergies: draftAction.allergies,
        medicines: draftAction.medicines,
        tests: draftAction.tests,
        target_visit_id: draftAction.target_visit_id ?? null,
        old_medicine_name: draftAction.old_medicine_name ?? null,
        new_medicine_name: draftAction.new_medicine_name ?? null,
        new_dosage: draftAction.new_dosage ?? null,
      });
      setStatusMessage(res.message);
      setDraftAction(null);
      if (confirmed && (res.status === "saved" || res.status === "corrected")) {
        await onDataChanged();
      }
      if (!muted && res.message) {
        speak(res.message, voiceLang);
      }
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : voiceLang === "bn"
          ? "তথ্য সংরক্ষণ ব্যর্থ হয়েছে।"
          : "Could not save the confirmed record."
      );
    } finally {
      setConfirming(false);
    }
  };

  const stateBadge = () => {
    if (panelState === "requesting_permission") return t(voiceLang, "voiceRequestingPermission");
    if (panelState === "recording") return `${t(voiceLang, "voiceListening")} ${formatTimer(recordingSeconds)}`;
    if (panelState === "uploading") return t(voiceLang, "voiceUploading");
    if (panelState === "processing") return t(voiceLang, "voiceProcessing");
    if (panelState === "error") return t(voiceLang, "voiceErrorState");
    if (panelState === "responding") return t(voiceLang, "voiceResponding");
    return t(voiceLang, "voiceIdle");
  };

  const recognitionWarning = getRecognitionErrorMessage();

  return (
    <div className="space-y-4">
      {/* Top Bar: Language Toggle + Mute + Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
        <div className="flex items-center gap-2">
          <span
            className={`cb-badge ${
              panelState === "recording"
                ? "bg-clinical-teal-soft text-clinical-teal border-clinical-teal-border"
                : panelState === "uploading" || panelState === "requesting_permission"
                ? "bg-caution-bg text-caution-text border-caution-border"
                : panelState === "error"
                ? "cb-status-allergy"
                : "bg-surface-subtle text-ink-secondary border-border"
            }`}
          >
            {panelState === "recording" && (
              <span className="w-2 h-2 rounded-full bg-clinical-teal animate-pulse" />
            )}
            {(panelState === "uploading" || panelState === "requesting_permission") && (
              <Loader2 className="w-3 h-3 animate-spin" />
            )}
            {stateBadge()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-surface-subtle p-0.5">
            <button
              type="button"
              onClick={() => setVoiceLang("en")}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                voiceLang === "en"
                  ? "bg-surface text-clinical-blue shadow-xs"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setVoiceLang("bn")}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                voiceLang === "bn"
                  ? "bg-surface text-clinical-blue shadow-xs"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              বাংলা
            </button>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            className="cb-btn-secondary h-8 px-2.5 text-xs"
            title={muted ? t(voiceLang, "voiceUnmuteAudio") : t(voiceLang, "voiceMuteAudio")}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {muted ? t(voiceLang, "voiceUnmuteAudio") : t(voiceLang, "voiceMuteAudio")}
            </span>
          </button>
        </div>
      </div>

      {/* Unsupported Browser Speech Recognition Notice */}
      {!sttSupported && (
        <div className="rounded-lg border border-caution-border bg-caution-bg px-3.5 py-2.5 text-xs text-caution-text flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{t(voiceLang, "voiceUnsupportedBrowser")}</span>
        </div>
      )}

      {/* Microphone Control + Real Audio Level Visualizer */}
      <div className="cb-card-subtle p-4 flex flex-col sm:flex-row items-center gap-4">
        <button
          type="button"
          onClick={handleToggleMic}
          disabled={!sttSupported || isRequestingPermission || isUploading || submitting || confirming}
          className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 transition shadow-sm ${
            isListening
              ? "bg-allergy-text text-white hover:opacity-90"
              : "bg-clinical-blue text-white hover:bg-clinical-blue-dark disabled:opacity-45"
          }`}
          aria-label={isListening ? t(voiceLang, "voiceStopListening") : t(voiceLang, "voiceStartListening")}
        >
          {isUploading || isRequestingPermission ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : isListening ? (
            <Square className="w-5 h-5" />
          ) : (
            <Mic className="w-6 h-6" />
          )}
        </button>

        <div className="flex-1 w-full space-y-2 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">
              {isRequestingPermission
                ? t(voiceLang, "voiceRequestingPermission")
                : isListening
                ? `${t(voiceLang, "voiceListening")} (${formatTimer(recordingSeconds)})`
                : isUploading
                ? t(voiceLang, "voiceUploading")
                : sttSupported
                ? t(voiceLang, "voiceStartListening")
                : t(voiceLang, "voiceTranscriptLabel")}
            </span>
            <span className="text-[11px] font-medium text-ink-muted">
              {isListening
                ? `REC ${formatTimer(recordingSeconds)}`
                : voiceLang === "bn"
                ? "Audio STT: বাংলা (bn)"
                : "Audio STT: English (en)"}
            </span>
          </div>

          {/* Genuine Microphone Audio Levels (flat 4px bars when mic is inactive) */}
          <div
            className="h-9 rounded-lg bg-surface border border-border px-3 flex items-center justify-center gap-1.5"
            aria-hidden="true"
          >
            {audioLevels.map((lvl, idx) => {
              const heightPx = isListening ? Math.max(4, Math.round(lvl * 26) + 4) : 4;
              return (
                <span
                  key={idx}
                  style={{ height: `${heightPx}px` }}
                  className={`w-1.5 rounded-full transition-all duration-75 ${
                    isListening ? "bg-clinical-teal" : "bg-border-strong"
                  }`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={!sttSupported || isRequestingPermission || isUploading || submitting}
              className={isListening ? "cb-btn-secondary h-8 px-3 text-xs" : "cb-btn-soft h-8 px-3 text-xs"}
            >
              {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>
                {isListening ? t(voiceLang, "voiceStopListening") : t(voiceLang, "voiceStartListening")}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Recognition / API Error Banners */}
      {(recognitionWarning || apiError) && (
        <div className="rounded-lg border border-allergy-border bg-allergy-bg px-3.5 py-2.5 text-xs text-allergy-text flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {recognitionWarning && <p>{recognitionWarning}</p>}
            {apiError && <p>{apiError}</p>}
          </div>
        </div>
      )}

      {/* Recognized Speech / Editable Manual Fallback Input */}
      <div className="space-y-2">
        <label className="cb-label">{t(voiceLang, "voiceTranscriptLabel")}</label>
        <textarea
          value={transcript}
          onChange={(e) => {
            setTranscript(e.target.value);
            if (apiError) setApiError(null);
          }}
          rows={2}
          placeholder={t(voiceLang, "voiceTranscriptPlaceholder")}
          className="cb-input w-full px-3 py-2 text-sm resize-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleSubmitMessage()}
            disabled={isListening || isUploading || submitting || confirming || !transcript.trim()}
            className="cb-btn-primary h-9 px-4 text-xs sm:text-sm"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{t(voiceLang, "voiceSendBtn")}</span>
          </button>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="space-y-1.5">
        <p className="cb-caption font-medium">{t(voiceLang, "voiceQuickPromptsLabel")}</p>
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_PROMPTS[voiceLang].map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={submitting || confirming}
              onClick={() => {
                setTranscript(prompt);
                handleSubmitMessage(prompt);
              }}
              className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-border text-ink-secondary hover:text-clinical-blue hover:border-clinical-blue-border transition"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Success Banner after Confirming */}
      {statusMessage && (
        <div className="rounded-lg border border-verified-border bg-verified-bg px-3.5 py-2.5 text-xs text-verified-text flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Assistant Response Section */}
      {response && (
        <div className="cb-card p-4 space-y-3 border-clinical-blue/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-clinical-blue" />
              <span className="text-xs font-semibold uppercase tracking-wide text-clinical-blue">
                {response.intent.replace("_", " ")}
              </span>
              {response.recalled_memory_used && (
                <span className="cb-badge bg-clinical-teal-soft text-clinical-teal border-clinical-teal-border">
                  <Brain className="w-3 h-3" />
                  {t(voiceLang, "voiceMemoryBadge")}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {ttsSupported && (
                <button
                  type="button"
                  onClick={() =>
                    isSpeaking
                      ? stopAudio()
                      : speak(response.reply_text, voiceLang, true)
                  }
                  className="cb-btn-secondary h-8 px-2.5 text-xs"
                >
                  {isSpeaking ? (
                    <>
                      <Square className="w-3 h-3" />
                      <span>{t(voiceLang, "voiceStopAudio")}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{t(voiceLang, "voicePlayReply")}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <p className="text-sm text-ink leading-relaxed whitespace-pre-line">
            {response.reply_text}
          </p>

          {(availabilityIssue === "no_bn_voice" ||
            (voiceLang === "bn" && !hasBengaliVoice && ttsSupported)) && (
            <div className="rounded-lg border border-caution-border bg-caution-bg px-3 py-2 text-xs text-caution-text">
              {t("bn", "voiceNoBengaliVoice")}
            </div>
          )}

          {availabilityIssue === "no_en_voice" && (
            <div className="rounded-lg border border-caution-border bg-caution-bg px-3 py-2 text-xs text-caution-text">
              {t(voiceLang, "voiceNoEnglishVoice")}
            </div>
          )}

          {/* Safety Alerts surfaced by rule engine */}
          {response.safety_alerts.length > 0 && (
            <div className="space-y-1.5">
              {response.safety_alerts.map((alert, i) => (
                <div
                  key={`${alert.item}-${i}`}
                  className="rounded-lg border border-allergy-border bg-allergy-bg px-3 py-2 text-xs text-allergy-text"
                >
                  <p className="font-semibold">{alert.title}</p>
                  <p>{alert.message}</p>
                </div>
              ))}
            </div>
          )}

          {/* Inline Doctor Briefing Summary Preview */}
          {response.briefing && (
            <div className="cb-card-subtle p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">
                  {response.briefing.patient_name} ({response.briefing.patient_code})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigateScreen("briefing");
                    onClose();
                  }}
                  className="text-clinical-blue font-semibold hover:underline"
                >
                  Open Briefing Screen
                </button>
              </div>
              {response.briefing.active_allergies.length > 0 && (
                <p className="text-allergy-text font-medium">
                  Allergies: {response.briefing.active_allergies.join(", ")}
                </p>
              )}
              <p className="text-ink-secondary">{response.briefing.summary_text}</p>
            </div>
          )}

          <p className="text-[11px] text-ink-muted border-t border-border pt-2">
            {response.disclaimer}
          </p>
        </div>
      )}

      {/* Mandatory Confirmation Card Before Persistence */}
      {draftAction && (
        <div className="cb-card p-4 border-clinical-teal-border bg-clinical-teal-soft/50 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">
              {t(voiceLang, "voiceConfirmCardTitle")}
            </h3>
            <button
              type="button"
              onClick={() => handleConfirmAction(false)}
              className="text-ink-muted hover:text-ink"
              aria-label={t(voiceLang, "voiceConfirmCancelBtn")}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-ink-secondary">{draftAction.summary_text}</p>

          {draftAction.action_type === "add_visit" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="cb-caption block mb-1">
                  {t(voiceLang, "voiceHospitalOptionalLabel")}
                </label>
                <input
                  type="text"
                  value={draftHospital}
                  onChange={(e) => setDraftHospital(e.target.value)}
                  placeholder="SSKM Hospital"
                  className="cb-input w-full h-9 px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="cb-caption block mb-1">
                  {t(voiceLang, "voiceDiagnosisOptionalLabel")}
                </label>
                <input
                  type="text"
                  value={draftDiagnosis}
                  onChange={(e) => setDraftDiagnosis(e.target.value)}
                  placeholder="Viral fever"
                  className="cb-input w-full h-9 px-2.5 text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={confirming}
              onClick={() => handleConfirmAction(true)}
              className="cb-btn-primary h-9 px-4 text-xs"
            >
              {confirming ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{t(voiceLang, "voiceConfirmSaveBtn")}</span>
            </button>
            <button
              type="button"
              disabled={confirming}
              onClick={() => handleConfirmAction(false)}
              className="cb-btn-secondary h-9 px-3 text-xs"
            >
              <span>{t(voiceLang, "voiceConfirmCancelBtn")}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
