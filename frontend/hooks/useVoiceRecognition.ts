"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { transcribeVoiceAudio } from "@/services/api";
import { Language } from "@/types/carebridge";

export type VoiceRecognitionErrorType =
  | "unsupported"
  | "unsupported_mime"
  | "permission_denied"
  | "empty_speech"
  | "upload_failed"
  | "recording_error"
  | "audio_capture"
  | "unknown"
  | null;

export type RecorderStatus =
  | "idle"
  | "requesting_permission"
  | "recording"
  | "uploading"
  | "error";

const ZERO_LEVELS = new Array<number>(12).fill(0);

const MIME_CANDIDATES = [
  { mime: "audio/webm;codecs=opus", ext: "webm" },
  { mime: "audio/webm", ext: "webm" },
  { mime: "audio/ogg;codecs=opus", ext: "ogg" },
  { mime: "audio/mp4", ext: "mp4" },
];

function pickRecordingFormat(): { mimeType: string; extension: string } | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return null;
  }
  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return { mimeType: "", extension: "webm" };
  }
  const found = MIME_CANDIDATES.find((c) => MediaRecorder.isTypeSupported(c.mime));
  if (found) {
    return { mimeType: found.mime, extension: found.ext };
  }
  return null;
}

function extensionFromMime(mime: string, fallbackExt: string): string {
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base.includes("ogg")) return "ogg";
  if (base.includes("mp4") || base.includes("m4a")) return "mp4";
  if (base.includes("wav")) return "wav";
  if (base.includes("mpeg") || base.includes("mp3")) return "mp3";
  if (base.includes("webm")) return "webm";
  return fallbackExt;
}

export function useVoiceRecognition(lang: Language) {
  const [isSupported, setIsSupported] = useState(false);
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [transcript, setTranscript] = useState("");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [errorType, setErrorType] = useState<VoiceRecognitionErrorType>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>(ZERO_LEVELS);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const unmountedRef = useRef(false);
  const langRef = useRef<Language>(lang);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      typeof MediaRecorder !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia);
    setIsSupported(supported);
  }, []);

  const stopHardwareAndMeters = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevels(ZERO_LEVELS);
  }, []);

  const stopListening = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        stopHardwareAndMeters();
        setStatus("error");
        setErrorType("recording_error");
      }
    } else {
      stopHardwareAndMeters();
      setStatus("idle");
    }
  }, [stopHardwareAndMeters]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        try {
          recorder.stop();
        } catch {
          // Ignore unmount stop errors
        }
      }
      recorderRef.current = null;
      stopHardwareAndMeters();
    };
  }, [stopHardwareAndMeters]);

  const startAudioMeter = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!audioCtxRef.current || !streamRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        const bars: number[] = [];
        const step = Math.max(1, Math.floor(dataArray.length / 12));
        for (let i = 0; i < 12; i += 1) {
          const val = dataArray[Math.min(dataArray.length - 1, i * step)] || 0;
          bars.push(Math.min(1, Number((val / 210).toFixed(3))));
        }
        setAudioLevels(bars);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Visual meter is optional; recording continues cleanly
    }
  }, []);

  const startListening = useCallback(async () => {
    if (
      typeof window === "undefined" ||
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setStatus("error");
      setErrorType("unsupported");
      return;
    }

    const format = pickRecordingFormat();
    if (!format) {
      setStatus("error");
      setErrorType("unsupported_mime");
      return;
    }

    setErrorType(null);
    setErrorMessage(null);
    setRecordingSeconds(0);
    setStatus("requesting_permission");
    chunksRef.current = [];

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
    } catch (err) {
      stopHardwareAndMeters();
      setStatus("error");
      const domErr = err as { name?: string };
      if (domErr?.name === "NotAllowedError" || domErr?.name === "PermissionDeniedError") {
        setErrorType("permission_denied");
      } else if (domErr?.name === "NotFoundError" || domErr?.name === "DevicesNotFoundError") {
        setErrorType("audio_capture");
      } else {
        setErrorType("unknown");
      }
      return;
    }

    try {
      const options: MediaRecorderOptions | undefined = format.mimeType
        ? { mimeType: format.mimeType }
        : undefined;
      const recorder = options
        ? new MediaRecorder(stream, options)
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        stopHardwareAndMeters();
        if (!unmountedRef.current) {
          setStatus("error");
          setErrorType("recording_error");
        }
      };

      recorder.onstop = async () => {
        const activeLang = langRef.current;
        const rawMime = recorder.mimeType || format.mimeType || "audio/webm";
        stopHardwareAndMeters();
        recorderRef.current = null;

        if (unmountedRef.current) return;

        const audioBlob = new Blob(chunksRef.current, { type: rawMime });
        chunksRef.current = [];

        if (!audioBlob || audioBlob.size === 0) {
          setStatus("error");
          setErrorType("empty_speech");
          return;
        }

        const ext = extensionFromMime(rawMime, format.extension);
        const filename = `carebridge-voice.${ext}`;
        setStatus("uploading");

        try {
          const result = await transcribeVoiceAudio(audioBlob, filename, activeLang);
          if (unmountedRef.current) return;

          const cleaned = (result.transcript || "").trim();
          if (!cleaned) {
            setStatus("error");
            setErrorType("empty_speech");
            return;
          }
          setTranscript(cleaned);
          setStatus("idle");
        } catch (err) {
          if (unmountedRef.current) return;
          setStatus("error");
          setErrorType("upload_failed");
          setErrorMessage(err instanceof Error ? err.message : null);
        }
      };

      startAudioMeter(stream);
      recorder.start(250);
      setStatus("recording");

      const startedAt = Date.now();
      timerRef.current = setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);
    } catch (err) {
      stopHardwareAndMeters();
      setStatus("error");
      const domErr = err as { name?: string };
      if (domErr?.name === "NotSupportedError") {
        setErrorType("unsupported_mime");
      } else {
        setErrorType("recording_error");
      }
    }
  }, [startAudioMeter, stopHardwareAndMeters]);

  const clearError = useCallback(() => {
    setErrorType(null);
    setErrorMessage(null);
    setStatus((prev) => (prev === "error" ? "idle" : prev));
  }, []);

  return {
    isSupported,
    status,
    isListening: status === "recording",
    isRequestingPermission: status === "requesting_permission",
    isUploading: status === "uploading",
    recordingSeconds,
    transcript,
    setTranscript,
    errorType,
    errorMessage,
    clearError,
    audioLevels,
    startListening,
    stopListening,
  };
}
