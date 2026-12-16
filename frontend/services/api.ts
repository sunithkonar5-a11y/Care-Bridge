import {
  DoctorBriefing,
  MedicalTest,
  Medicine,
  MemoryResponse,
  PatientProfile,
  PrescriptionDocument,
  SafetyCheckResponse,
  Visit,
} from "@/types/carebridge";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TOKEN_KEY = "carebridge_token";
const LOCAL_STATE_KEY = "carebridge_demo_fallback_v2";

export interface AuthSessionResponse {
  access_token: string;
  token_type: string;
  is_guest: boolean;
  patient: PatientProfile;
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

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) message = err.detail;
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

// --- Offline/Demo Fallback Store (activates seamlessly only if FastAPI is unreachable) ---

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

interface LocalFallbackData {
  patient: PatientProfile;
  visits: Visit[];
  memoryWiped: boolean;
}

function getDefaultFallbackData(): LocalFallbackData {
  return {
    patient: {
      patient_id: 1,
      patient_code: "CB-001",
      name: "Mr. Rahman",
      date_of_birth: "1964-04-15",
      age: 62,
      phone: "01711000001",
      blood_group: "B+",
      preferred_language: "en",
      next_follow_up_note: "in 1 month",
      allergies: [
        { allergy_id: 1, allergy_name: "Penicillin", severity: "High", status: "active" },
      ],
      created_at: new Date().toISOString(),
    },
    visits: [
      {
        visit_id: 1,
        patient_id: 1,
        hospital_name: "SSKM Hospital",
        doctor_name: "Dr. R. Mukherjee",
        visit_date: daysAgoIso(14),
        diagnosis: "Viral Fever",
        notes: "Advised hydration, temperature monitoring, and follow-up in 1 month.",
        follow_up_date: "1 month",
        medicines: [
          {
            medicine_id: 1,
            medicine_name: "Paracetamol",
            dosage: "500 mg",
            frequency: "SOS / As written",
            duration: "5 days",
          },
        ],
        tests: [
          {
            test_id: 1,
            test_name: "HbA1c",
            test_date: daysAgoIso(14),
            result: "7.8%",
            status: "completed",
          },
          {
            test_id: 2,
            test_name: "Blood test",
            test_date: daysAgoIso(14),
            status: "ordered",
          },
        ],
        created_at: new Date().toISOString(),
      },
      {
        visit_id: 2,
        patient_id: 1,
        hospital_name: "NRS Medical College",
        doctor_name: "Dr. A. Sen",
        visit_date: "2025-03-10",
        diagnosis: "Hypertension",
        notes: "Blood pressure 146/92 mmHg. Continue daily antihypertensive.",
        medicines: [
          {
            medicine_id: 2,
            medicine_name: "Amlodipine",
            dosage: "5 mg",
            frequency: "Once daily",
            duration: "Ongoing",
          },
        ],
        tests: [],
        created_at: new Date().toISOString(),
      },
      {
        visit_id: 3,
        patient_id: 1,
        hospital_name: "Private Hospital",
        doctor_name: "Dr. S. Dasgupta",
        visit_date: "2025-02-01",
        diagnosis: "Diabetes Checkup",
        notes: "Routine glycemic and lipid monitoring.",
        medicines: [
          {
            medicine_id: 3,
            medicine_name: "Metformin",
            dosage: "500 mg",
            frequency: "Twice daily",
            duration: "Ongoing",
          },
          {
            medicine_id: 4,
            medicine_name: "Atorvastatin",
            dosage: "10 mg",
            frequency: "Once nightly",
            duration: "Ongoing",
          },
        ],
        tests: [
          {
            test_id: 3,
            test_name: "HbA1c",
            test_date: "2025-02-01",
            result: "7.8%",
            status: "completed",
          },
          {
            test_id: 4,
            test_name: "Lipid Profile",
            test_date: "2025-02-01",
            result: "LDL 118 mg/dL",
            status: "completed",
          },
        ],
        created_at: new Date().toISOString(),
      },
      {
        visit_id: 4,
        patient_id: 1,
        hospital_name: "Medical College Kolkata",
        doctor_name: "Dr. K. Basu",
        visit_date: "2024-11-18",
        diagnosis: "Annual Health Review",
        notes: "Baseline cardiac & metabolic check.",
        medicines: [],
        tests: [
          {
            test_id: 5,
            test_name: "ECG",
            test_date: "2024-11-18",
            result: "Normal sinus rhythm",
            status: "completed",
          },
        ],
        created_at: new Date().toISOString(),
      },
    ],
    memoryWiped: false,
  };
}

function loadFallback(): LocalFallbackData {
  if (typeof window === "undefined") return getDefaultFallbackData();
  const raw = localStorage.getItem(LOCAL_STATE_KEY);
  if (!raw) {
    const def = getDefaultFallbackData();
    localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(def));
    return def;
  }
  try {
    return JSON.parse(raw) as LocalFallbackData;
  } catch {
    return getDefaultFallbackData();
  }
}

function saveFallback(data: LocalFallbackData) {
  if (typeof window !== "undefined") {
    localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(data));
  }
}

function isNetworkError(err: unknown): boolean {
  return err instanceof TypeError;
}

// --- Public API Methods ---

export async function loginWithPhone(phone: string, password: string): Promise<AuthSessionResponse> {
  try {
    const res = await apiFetch<AuthSessionResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ phone, password }),
    });
    saveToken(res.access_token);
    return res;
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    if (
      (phone.trim() === "01711000001" || phone.trim() === "+8801711000001") &&
      password === "carebridge"
    ) {
      const token = "offline-demo-token";
      saveToken(token);
      return { access_token: token, token_type: "bearer", is_guest: false, patient: fb.patient };
    }
    throw new Error("Invalid phone number or password (Demo: 01711000001 / carebridge)");
  }
}

export async function loginAsGuest(): Promise<AuthSessionResponse> {
  try {
    const res = await apiFetch<AuthSessionResponse>("/auth/guest", { method: "POST" });
    saveToken(res.access_token);
    return res;
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    const token = "offline-guest-token";
    saveToken(token);
    return { access_token: token, token_type: "bearer", is_guest: true, patient: fb.patient };
  }
}

export async function fetchProfile(): Promise<PatientProfile> {
  try {
    return await apiFetch<PatientProfile>("/patients/me");
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    return loadFallback().patient;
  }
}

export async function updateProfile(
  patch: Partial<Pick<PatientProfile, "name" | "phone" | "blood_group" | "preferred_language" | "next_follow_up_note">>
): Promise<PatientProfile> {
  try {
    return await apiFetch<PatientProfile>("/patients/me", {
      method: "PUT",
      body: JSON.stringify(patch),
    });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    fb.patient = { ...fb.patient, ...patch };
    saveFallback(fb);
    return fb.patient;
  }
}

export async function fetchVisits(): Promise<Visit[]> {
  try {
    return await apiFetch<Visit[]>("/visits");
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    return loadFallback().visits;
  }
}

export async function createVisit(payload: {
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
  try {
    return await apiFetch<Visit>("/visits", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    const newVisit: Visit = {
      visit_id: Date.now(),
      patient_id: fb.patient.patient_id,
      hospital_name: payload.hospital_name,
      doctor_name: payload.doctor_name,
      visit_date: payload.visit_date,
      diagnosis: payload.diagnosis,
      notes: payload.notes,
      follow_up_date: payload.follow_up_date,
      medicines: payload.medicines,
      tests: payload.tests,
      created_at: new Date().toISOString(),
    };
    for (const a of payload.allergies) {
      if (a.trim() && !fb.patient.allergies.some((x) => x.allergy_name.toLowerCase() === a.toLowerCase())) {
        fb.patient.allergies.push({
          allergy_id: Date.now() + Math.floor(Math.random() * 100),
          allergy_name: a.trim(),
          severity: "High",
          status: "active",
        });
      }
    }
    fb.visits.unshift(newVisit);
    fb.memoryWiped = false;
    saveFallback(fb);
    return newVisit;
  }
}

export async function deleteVisit(visitId: number): Promise<void> {
  try {
    await apiFetch<void>(`/visits/${visitId}`, { method: "DELETE" });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    fb.visits = fb.visits.filter((v) => v.visit_id !== visitId);
    saveFallback(fb);
  }
}

export async function checkSafety(medicines: string[], tests: string[]): Promise<SafetyCheckResponse> {
  try {
    return await apiFetch<SafetyCheckResponse>("/visits/safety-check", {
      method: "POST",
      body: JSON.stringify({ medicines, tests }),
    });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    const alerts: SafetyCheckResponse["alerts"] = [];
    const penTerms = ["penicillin", "amoxicillin", "ampicillin", "augmentin"];
    for (const med of medicines) {
      if (
        fb.patient.allergies.some(
          (a) =>
            med.toLowerCase().includes(a.allergy_name.toLowerCase()) ||
            (a.allergy_name.toLowerCase() === "penicillin" &&
              penTerms.some((p) => med.toLowerCase().includes(p)))
        )
      ) {
        alerts.push({
          alert_type: "allergy_clash",
          severity: "high",
          title: "Allergy Clash Detected",
          message: `New prescription includes ${med}, but you have a recorded Penicillin allergy.`,
          item: med,
        });
      }
    }
    for (const test of tests) {
      if (fb.visits.some((v) => v.tests.some((t) => t.test_name.toLowerCase().includes(test.toLowerCase())))) {
        alerts.push({
          alert_type: "repeat_test",
          severity: "info",
          title: "Recent Test Found",
          message: `${test} test done recently — avoid repeat test.`,
          item: test,
        });
      }
    }
    return {
      alerts,
      has_allergy_clash: alerts.some((a) => a.alert_type === "allergy_clash"),
      has_repeat_test: alerts.some((a) => a.alert_type === "repeat_test"),
    };
  }
}

export async function fetchDoctorBriefing(reasonForVisit?: string): Promise<DoctorBriefing> {
  try {
    return await apiFetch<DoctorBriefing>("/visits/briefing", {
      method: "POST",
      body: JSON.stringify({ reason_for_visit: reasonForVisit || null }),
    });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    const latest = fb.visits[0];
    const allergies = fb.patient.allergies.map((a) => a.allergy_name);
    return {
      patient_name: fb.patient.name,
      patient_code: fb.patient.patient_code,
      age: fb.patient.age,
      generated_at: new Date().toISOString(),
      key_medical_history: [
        ...allergies.map((a) => `Allergy: ${a}`),
        "Hypertension",
        "Diabetes (HbA1c 7.8%)",
      ],
      recent_visit_label: "Recent Visit (2 weeks ago)",
      recent_visit_details: latest
        ? [
            latest.hospital_name,
            latest.diagnosis || "General Consultation",
            latest.medicines.map((m) => m.medicine_name).join(", "),
          ]
        : [],
      active_allergies: allergies,
      allergy_alert_banner: allergies.length
        ? `Avoid ${allergies.join(", ")} in new prescriptions.`
        : null,
      recent_tests: ["HbA1c (7.8%)", "Lipid Profile"],
      memory_highlights: allergies.map((a) => `${a} allergy`),
      safety_alerts: [],
      summary_text: `CareBridge Doctor Briefing — ${fb.patient.name} (${fb.patient.patient_code})`,
    };
  }
}

export async function fetchMemory(query?: string): Promise<MemoryResponse> {
  try {
    const qs = query ? `?query=${encodeURIComponent(query)}` : "";
    return await apiFetch<MemoryResponse>(`/memory${qs}`);
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    if (fb.memoryWiped) {
      return { provider: "carebridge-local-memory", items: [], total: 0 };
    }
    return {
      provider: "carebridge-local-memory",
      items: [
        ...fb.patient.allergies.map((a) => ({
          memory_id: `a-${a.allergy_id}`,
          category: "allergy",
          summary: `${a.allergy_name} allergy`,
          source: "patient_record",
          recorded_at: new Date().toISOString(),
        })),
        {
          memory_id: "m-diabetes",
          category: "visit",
          summary: "Diabetes history",
          source: "Private Hospital",
          recorded_at: "2025-02-01",
        },
        {
          memory_id: "m-last-visit",
          category: "visit",
          summary: "Last visit: 2 weeks ago",
          source: "SSKM Hospital",
          recorded_at: daysAgoIso(14),
        },
      ],
      total: 3,
    };
  }
}

export async function forgetMemory(wipeRecords = false): Promise<void> {
  try {
    await apiFetch(`/memory?wipe_records=${wipeRecords}`, { method: "DELETE" });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    fb.memoryWiped = true;
    if (wipeRecords) {
      fb.visits = [];
      fb.patient.allergies = [];
    }
    saveFallback(fb);
  }
}

export async function uploadAndProcessPrescription(file: File): Promise<PrescriptionDocument> {
  const localUrl = URL.createObjectURL(file);
  try {
    const formData = new FormData();
    formData.append("file", file);
    const uploaded = await apiFetch<PrescriptionDocument>("/prescriptions/upload", {
      method: "POST",
      body: formData,
    });
    const processed = await apiFetch<PrescriptionDocument>(
      `/prescriptions/${uploaded.document_id}/process`,
      { method: "POST" }
    );
    return { ...processed, local_preview_url: localUrl };
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    // Offline fallback demo extraction
    const isClash = file.name.toLowerCase().includes("penicillin") || file.name.toLowerCase().includes("amox");
    return {
      document_id: Date.now(),
      original_filename: file.name,
      mime_type: file.type || "image/png",
      local_preview_url: localUrl,
      ocr_provider: "paddleocr-demo-fallback",
      verification_status: "pending",
      uploaded_at: new Date().toISOString(),
      extracted_text: isClash
        ? "SSKM Hospital\nDr. A. Chatterjee\nDiagnosis: Acute Tonsillitis\n1. Amoxicillin 500 mg - Twice daily - 5 days\nTests Ordered: HbA1c"
        : "SSKM Hospital\nDr. R. Mukherjee\nDiagnosis: Viral fever\n1. Paracetamol 500 mg - As written - 5 days\nTests Ordered: Blood test\nFollow-up: 1 month",
      extracted_data: {
        patient_name: "Mr. Rahman",
        hospital_name: "SSKM Hospital",
        doctor_name: isClash ? "Dr. A. Chatterjee" : "Dr. R. Mukherjee",
        prescription_date: new Date().toISOString().slice(0, 10),
        diagnosis: isClash ? "Acute Tonsillitis" : "Viral fever",
        medicines: isClash
          ? [
              {
                name: "Amoxicillin",
                dosage: "500 mg",
                frequency: "Twice daily",
                duration: "5 days",
                verification_required: true,
              },
            ]
          : [
              {
                name: "Paracetamol",
                dosage: "500 mg",
                frequency: "As written",
                duration: "5 days",
                verification_required: true,
              },
            ],
        tests: [{ name: isClash ? "HbA1c" : "Blood test", status: "ordered" }],
        follow_up: "1 month",
        allergies_mentioned: [],
        uncertain_fields: ["medicine:Paracetamol"],
      },
    };
  }
}

export async function verifyPrescriptionDocument(
  documentId: number,
  payload: {
    hospital_name: string;
    doctor_name?: string;
    visit_date: string;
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
  try {
    return await apiFetch<PrescriptionDocument>(`/prescriptions/${documentId}/verify`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    if (payload.action === "verify" && payload.confirmed) {
      await createVisit({
        hospital_name: payload.hospital_name,
        doctor_name: payload.doctor_name,
        visit_date: payload.visit_date,
        diagnosis: payload.diagnosis,
        notes: payload.notes,
        follow_up_date: payload.follow_up_date,
        medicines: payload.medicines,
        tests: payload.tests,
        allergies: payload.allergies,
      });
    }
    return {
      document_id: documentId,
      original_filename: "prescription",
      mime_type: "image/png",
      verification_status: payload.action === "verify" ? "verified" : "rejected",
      uploaded_at: new Date().toISOString(),
    };
  }
}

export async function addPatientAllergy(allergyName: string, severity = "High"): Promise<void> {
  try {
    await apiFetch("/patients/me/allergies", {
      method: "POST",
      body: JSON.stringify({ allergy_name: allergyName, severity, status: "active" }),
    });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    if (!fb.patient.allergies.some((a) => a.allergy_name.toLowerCase() === allergyName.toLowerCase())) {
      fb.patient.allergies.push({
        allergy_id: Date.now(),
        allergy_name: allergyName,
        severity,
        status: "active",
      });
      saveFallback(fb);
    }
  }
}

export async function removePatientAllergy(allergyId: number): Promise<void> {
  try {
    await apiFetch(`/patients/me/allergies/${allergyId}`, { method: "DELETE" });
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const fb = loadFallback();
    fb.patient.allergies = fb.patient.allergies.filter((a) => a.allergy_id !== allergyId);
    saveFallback(fb);
  }
}

export function getPrescriptionFileUrl(documentId: number): string {
  return `${API_BASE}/prescriptions/${documentId}/file`;
}
