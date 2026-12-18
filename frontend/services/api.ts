import {
  DiscoveredHospital,
  DoctorBriefing,
  HealthStatus,
  HospitalCatalogRecord,
  HospitalCitiesResponse,
  HospitalDiscoveryResponse,
  Language,
  LoginChallengeResponse,
  MedicalTest,
  Medicine,
  MemoryResponse,
  PatientProfile,
  PrescriptionDocument,
  SafetyCheckResponse,
  Visit,
  VoiceAssistantResponse,
  VoiceConfirmRequest,
  VoiceConfirmResponse,
  VoiceConversationTurn,
  VoiceTranscribeResponse,
} from "@/types/carebridge";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TOKEN_KEY = "carebridge_token";

export interface AuthSessionResponse {
  access_token: string;
  token_type: string;
  is_guest: boolean;
  patient: PatientProfile;
}

export interface RegisterPayload {
  name: string;
  phone: string;
  email: string;
  password: string;
  date_of_birth?: string | null;
  blood_group?: string | null;
  preferred_language: Language;
  consent_accepted: boolean;
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token: string) {
  if (typeof window !== "undefined") {
    localStorage.setItem(TOKEN_KEY, token);
  }
}

export function clearToken() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getStoredToken(): string | null {
  return getToken();
}

async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 60000
): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      signal: init.signal ?? controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Request timed out while waiting for CareBridge backend. Please try again.");
    }
    throw new Error(
      `Cannot connect to CareBridge backend at ${API_BASE}. Make sure the FastAPI server is running.`
    );
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (typeof err?.detail === "string") {
        message = err.detail;
      } else if (Array.isArray(err?.detail) && err.detail[0]?.msg) {
        message = err.detail[0].msg;
      }
    } catch {
      // ignore non-JSON error
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

// --- Public API Methods (No offline fake fallback; errors surface clearly) ---

export async function fetchHealth(): Promise<HealthStatus> {
  return apiFetch<HealthStatus>("/health");
}

export async function registerPatient(payload: RegisterPayload): Promise<LoginChallengeResponse> {
  return apiFetch<LoginChallengeResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function loginWithPassword(
  identifier: string,
  password: string
): Promise<LoginChallengeResponse> {
  return apiFetch<LoginChallengeResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
}

export async function startEmailEnrollment(
  enrollmentToken: string,
  email: string
): Promise<LoginChallengeResponse> {
  return apiFetch<LoginChallengeResponse>("/auth/enroll-email/start", {
    method: "POST",
    body: JSON.stringify({ enrollment_token: enrollmentToken, email }),
  });
}

export async function verifyLoginOtp(
  challengeId: string,
  otp: string
): Promise<AuthSessionResponse> {
  const res = await apiFetch<AuthSessionResponse>("/auth/verify-login-otp", {
    method: "POST",
    body: JSON.stringify({ challenge_id: challengeId, otp }),
  });
  saveToken(res.access_token);
  return res;
}

export async function resendLoginOtp(challengeId: string): Promise<LoginChallengeResponse> {
  return apiFetch<LoginChallengeResponse>("/auth/resend-login-otp", {
    method: "POST",
    body: JSON.stringify({ challenge_id: challengeId }),
  });
}

export async function logoutSession(): Promise<void> {
  try {
    await apiFetch("/auth/logout", { method: "POST" });
  } catch {
    // clear local token even if server session already expired
  } finally {
    clearToken();
  }
}

export async function loginAsGuest(): Promise<AuthSessionResponse> {
  const res = await apiFetch<AuthSessionResponse>("/auth/guest", { method: "POST" });
  saveToken(res.access_token);
  return res;
}

export async function fetchProfile(): Promise<PatientProfile> {
  return apiFetch<PatientProfile>("/patients/me");
}

export async function updateProfile(
  patch: Partial<
    Pick<
      PatientProfile,
      | "name"
      | "phone"
      | "blood_group"
      | "preferred_language"
      | "next_follow_up_note"
      | "consent_given"
    >
  >
): Promise<PatientProfile> {
  return apiFetch<PatientProfile>("/patients/me", {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export async function forgetMeAccount(): Promise<void> {
  await apiFetch("/patients/me", { method: "DELETE" });
  clearToken();
}

export async function fetchVisits(): Promise<Visit[]> {
  return apiFetch<Visit[]>("/visits");
}

export async function createVisit(payload: {
  hospital_id?: number;
  selected_hospital?: {
    provider: string;
    provider_place_id: string;
    name: string;
    facility_type: "hospital" | "clinic";
    address?: string | null;
    city?: string | null;
    state?: string | null;
  };
  hospital_name: string;
  doctor_name?: string;
  visit_date: string;
  diagnosis?: string;
  notes?: string;
  follow_up_date?: string;
  medicines: Medicine[];
  tests: MedicalTest[];
  allergies: string[];
}): Promise<Visit> {
  return apiFetch<Visit>("/visits", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// --- Hospital Directory API (Centralized Demo Dataset) ---

export async function fetchHospitalCities(state?: string): Promise<HospitalCitiesResponse> {
  const qs = state ? `?state=${encodeURIComponent(state)}` : "";
  return apiFetch<HospitalCitiesResponse>(`/api/hospitals/cities${qs}`);
}

export async function fetchHospitalsByCity(params: {
  city: string;
  state: string;
  query?: string;
}): Promise<HospitalDiscoveryResponse> {
  const qs = new URLSearchParams({
    city: params.city,
    state: params.state,
  });
  if (params.query?.trim()) {
    qs.set("query", params.query.trim());
  }
  return apiFetch<HospitalDiscoveryResponse>(`/api/hospitals?${qs.toString()}`);
}

export async function searchHospitalsByName(params: {
  query: string;
  city: string;
  state: string;
}): Promise<HospitalDiscoveryResponse> {
  const qs = new URLSearchParams({
    query: params.query,
    city: params.city,
    state: params.state,
  });
  return apiFetch<HospitalDiscoveryResponse>(`/api/hospitals/search?${qs.toString()}`);
}

export async function selectHospitalRecord(
  hospital: DiscoveredHospital
): Promise<HospitalCatalogRecord> {
  return apiFetch<HospitalCatalogRecord>("/api/hospitals/select", {
    method: "POST",
    body: JSON.stringify({
      provider: hospital.provider,
      provider_place_id: hospital.provider_place_id,
      name: hospital.hospital_name || hospital.name,
      facility_type: hospital.facility_type,
      address: hospital.locality ?? null,
      city: hospital.city ?? null,
      state: hospital.state ?? null,
    }),
  });
}

export async function deleteVisit(visitId: number): Promise<void> {
  await apiFetch<void>(`/visits/${visitId}`, { method: "DELETE" });
}

export async function checkSafety(medicines: string[], tests: string[]): Promise<SafetyCheckResponse> {
  return apiFetch<SafetyCheckResponse>("/visits/safety-check", {
    method: "POST",
    body: JSON.stringify({ medicines, tests }),
  });
}

export async function fetchDoctorBriefing(reasonForVisit?: string): Promise<DoctorBriefing> {
  return apiFetch<DoctorBriefing>("/visits/briefing", {
    method: "POST",
    body: JSON.stringify({ reason_for_visit: reasonForVisit || null }),
  });
}

export async function fetchMemory(query?: string): Promise<MemoryResponse> {
  const qs = query ? `?query=${encodeURIComponent(query)}` : "";
  return apiFetch<MemoryResponse>(`/memory${qs}`);
}

export async function forgetMemory(wipeRecords = false): Promise<void> {
  await apiFetch(`/memory?wipe_records=${wipeRecords}`, { method: "DELETE" });
  if (wipeRecords) {
    clearToken();
  }
}

export type PrescriptionUploadStep = "reading" | "extracting";

export async function uploadAndProcessPrescription(
  file: File,
  onProgress?: (step: PrescriptionUploadStep) => void
): Promise<PrescriptionDocument> {
  const localUrl = URL.createObjectURL(file);
  const formData = new FormData();
  formData.append("file", file);

  onProgress?.("reading");
  const uploaded = await apiFetch<PrescriptionDocument>(
    "/prescriptions/upload",
    {
      method: "POST",
      body: formData,
    },
    45000
  );

  const stageTimer = setTimeout(() => onProgress?.("extracting"), 1500);
  try {
    const processed = await apiFetch<PrescriptionDocument>(
      `/prescriptions/${uploaded.document_id}/process`,
      { method: "POST" },
      90000
    );
    onProgress?.("extracting");
    return { ...processed, local_preview_url: localUrl };
  } finally {
    clearTimeout(stageTimer);
  }
}

export async function reextractPrescriptionText(
  documentId: number,
  extractedText: string
): Promise<PrescriptionDocument> {
  return apiFetch<PrescriptionDocument>(`/prescriptions/${documentId}/re-extract`, {
    method: "POST",
    body: JSON.stringify({ extracted_text: extractedText }),
  });
}

export async function verifyPrescriptionDocument(
  documentId: number,
  payload: {
    hospital_name?: string;
    doctor_name?: string;
    visit_date?: string;
    diagnosis?: string;
    notes?: string;
    follow_up_date?: string;
    medicines: Medicine[];
    tests: MedicalTest[];
    allergies: string[];
    confirmed: boolean;
    action: "verify" | "reject";
  }
): Promise<PrescriptionDocument> {
  return apiFetch<PrescriptionDocument>(`/prescriptions/${documentId}/verify`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function addPatientAllergy(allergyName: string, severity = "High"): Promise<void> {
  await apiFetch("/patients/me/allergies", {
    method: "POST",
    body: JSON.stringify({ allergy_name: allergyName, severity, status: "active" }),
  });
}

export async function removePatientAllergy(allergyId: number): Promise<void> {
  await apiFetch(`/patients/me/allergies/${allergyId}`, { method: "DELETE" });
}

export function getPrescriptionFileUrl(documentId: number): string {
  return `${API_BASE}/prescriptions/${documentId}/file`;
}

export async function transcribeVoiceAudio(
  audioBlob: Blob,
  filename: string,
  language: Language
): Promise<VoiceTranscribeResponse> {
  const formData = new FormData();
  formData.append("file", audioBlob, filename);
  formData.append("language", language);
  return apiFetch<VoiceTranscribeResponse>(
    "/api/voice/transcribe",
    {
      method: "POST",
      body: formData,
    },
    60000
  );
}

export async function sendVoiceAssistantMessage(payload: {
  message: string;
  language: Language;
  context?: Record<string, unknown> | null;
  history?: VoiceConversationTurn[];
}): Promise<VoiceAssistantResponse> {
  return apiFetch<VoiceAssistantResponse>("/api/voice/assistant", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function confirmVoiceAction(
  payload: VoiceConfirmRequest
): Promise<VoiceConfirmResponse> {
  return apiFetch<VoiceConfirmResponse>("/api/voice/confirm", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
