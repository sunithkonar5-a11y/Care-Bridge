"use client";

import { useCallback, useEffect, useState } from "react";
import { Language } from "@/types/carebridge";

export type SpeechAvailabilityIssue =
  | "unsupported"
  | "no_bn_voice"
  | "no_en_voice"
  | null;

export function useSpeechSynthesis() {
  const [isSupported, setIsSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [availabilityIssue, setAvailabilityIssue] =
    useState<SpeechAvailabilityIssue>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setIsSupported(false);
      return;
    }
    setIsSupported(true);

    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setVoices(list);
    };

    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
      window.speechSynthesis.cancel();
    };
  }, []);

  const findVoiceForLanguage = useCallback(
    (lang: Language): SpeechSynthesisVoice | null => {
      const list =
        voices.length > 0
          ? voices
          : typeof window !== "undefined" && "speechSynthesis" in window
          ? window.speechSynthesis.getVoices()
          : [];

      if (lang === "bn") {
        return (
          list.find((v) => v.lang.toLowerCase() === "bn-in") ||
          list.find((v) => v.lang.toLowerCase().startsWith("bn")) ||
          null
        );
      }

      return (
        list.find((v) => v.lang.toLowerCase() === "en-in") ||
        list.find((v) => v.lang.toLowerCase().startsWith("en")) ||
        null
      );
    },
    [voices]
  );

  const hasBengaliVoice = Boolean(findVoiceForLanguage("bn"));
  const hasEnglishVoice = Boolean(findVoiceForLanguage("en"));

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string, lang: Language, forcePlay = false): boolean => {
      if (!text.trim()) return false;
      if (muted && !forcePlay) return false;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setAvailabilityIssue("unsupported");
        return false;
      }

      const matchingVoice = findVoiceForLanguage(lang);
      if (lang === "bn" && !matchingVoice) {
        // Never switch Bengali playback to an English or unrelated voice.
        setAvailabilityIssue("no_bn_voice");
        setIsSpeaking(false);
        return false;
      }
      if (lang === "en" && !matchingVoice && voices.length > 0) {
        setAvailabilityIssue("no_en_voice");
        setIsSpeaking(false);
        return false;
      }

      setAvailabilityIssue(null);
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === "bn" ? "bn-IN" : "en-IN";
      if (matchingVoice) {
        utterance.voice = matchingVoice;
      }
      utterance.rate = 0.98;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
      return true;
    },
    [findVoiceForLanguage, muted, voices.length]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next) stop();
      return next;
    });
  }, [stop]);

  return {
    isSupported,
    isSpeaking,
    muted,
    hasBengaliVoice,
    hasEnglishVoice,
    availabilityIssue,
    speak,
    stop,
    toggleMute,
    clearIssue: () => setAvailabilityIssue(null),
  };
}
