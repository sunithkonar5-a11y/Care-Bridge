export type Language = "en" | "bn";

export type AppScreen =
  | "dashboard"
  | "hospitals"
  | "add-visit"
  | "visits"
  | "briefing"
  | "memory"
  | "profile"
  | "settings";

export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  demo_mode: boolean;
  integrations: {
    paddleocr_live: boolean;
    groq_live: boolean;
    geniffy_live: boolean;
  };
}

export interface Allergy {
  allergy_id: number;
  allergy_name: string;
  severity: string;
  status: "active" | "inactive";
}

export interface PatientProfile {
  patient_id: number;
  patient_code: string;
  name: string;
  date_of_birth?: string | null;
  age?: number | null;
  phone: string;
  email?: string | null;
  email_verified?: boolean;
  blood_group?: string | null;
  preferred_language: Language;
  next_follow_up_note?: string | null;
  consent_accepted?: boolean;
  consented_at?: string | null;
  consent_given: boolean;
  consent_at: string | null;
  allergies: Allergy[];
  created_at: string;
}

export interface Medicine {
  medicine_id?: number;
  medicine_name: string;
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  instructions?: string | null;
}

export interface MedicalTest {
  test_id?: number;
  test_name: string;
  test_date?: string | null;
  result?: string | null;
  status: "ordered" | "completed" | "cancelled";
}

export interface HospitalCatalogRecord {
  id: number;
  provider: string;
  provider_place_id: string;
  name: string;
  facility_type: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  phone?: string | null;
  website?: string | null;
  created_at: string;
  updated_at: string;
}

export type HospitalCategory = "government" | "private" | "specialist";

export interface DiscoveredHospital {
  hospital_id: string;
  hospital_name: string;
  state: string;
  city: string;
  locality?: string | null;
  hospital_type?: HospitalCategory | null;
  provider: string;
  provider_place_id: string;
  name: string;
  facility_type: "hospital" | "clinic";
  source_label: string;
  attribution: string;
}

export interface SelectedHospitalState extends DiscoveredHospital {
  catalog_id?: number | null;
}

export interface HospitalCityGroup {
  state: string;
  cities: string[];
}

export interface HospitalCitiesResponse {
  states: HospitalCityGroup[];
}

export interface HospitalDiscoveryResponse {
  mode: "city" | "search";
  provider: string;
  source_label: string;
  attribution: string;
  total: number;
  hospitals: DiscoveredHospital[];
}

export interface Visit {
  visit_id: number;
  patient_id: number;
  hospital_id?: number | null;
  hospital_name: string;
  hospital?: HospitalCatalogRecord | null;
  doctor_name?: string | null;
  visit_date: string;
  diagnosis?: string | null;
  notes?: string | null;
  follow_up_date?: string | null;
  medicines: Medicine[];
  tests: MedicalTest[];
  created_at: string;
}

export interface ExtractedMedicine {
  name: string;
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  instructions?: string | null;
  verification_required: boolean;
}

export interface ExtractedTest {
  name: string;
  status: "ordered" | "completed" | "cancelled";
  result?: string | null;
}

export interface ExtractedPrescriptionData {
  patient_name?: string | null;
  hospital_name?: string | null;
  doctor_name?: string | null;
  prescription_date?: string | null;
  diagnosis?: string | null;
  medicines: ExtractedMedicine[];
  tests: ExtractedTest[];
  follow_up?: string | null;
  allergies_mentioned: string[];
  uncertain_fields: string[];
}

export interface PrescriptionDocument {
  document_id: number;
  visit_id?: number | null;
  original_filename: string;
  mime_type: string;
  extracted_text?: string | null;
  extracted_data?: ExtractedPrescriptionData | null;
  ocr_provider?: string | null;
  verification_status: "pending" | "verified" | "rejected";
  uploaded_at: string;
  local_preview_url?: string;
}

export interface SafetyAlert {
  alert_type: "allergy_clash" | "repeat_test";
  severity: "high" | "medium" | "info";
  title: string;
  message: string;
  item: string;
}

export interface SafetyCheckResponse {
  alerts: SafetyAlert[];
  has_allergy_clash: boolean;
  has_repeat_test: boolean;
}

export interface DoctorBriefing {
  patient_name: string;
  patient_code: string;
  age?: number | null;
  generated_at: string;
  key_medical_history: string[];
  recent_visit_label?: string | null;
  recent_visit_details: string[];
  active_allergies: string[];
  allergy_alert_banner?: string | null;
  recent_tests: string[];
  memory_highlights: string[];
  safety_alerts: SafetyAlert[];
  summary_text: string;
}

export interface MemoryEntry {
  memory_id: string;
  category: string;
  summary: string;
  source: string;
  recorded_at: string;
}

export interface MemoryResponse {
  provider: string;
  items: MemoryEntry[];
  total: number;
}

export interface LoginChallengeResponse {
  status: "otp_required" | "email_enrollment_required";
  challenge_id?: string | null;
  enrollment_token?: string | null;
  masked_email?: string | null;
  expires_in?: number | null;
  expires_in_seconds?: number | null;
  resend_cooldown_seconds?: number | null;
  message: string;
}

export type VoiceIntentType =
  | "medical_history"
  | "previous_visit"
  | "allergy_query"
  | "tests_query"
  | "record_allergy"
  | "record_visit"
  | "correction"
  | "doctor_briefing"
  | "navigation"
  | "emergency"
  | "help"
  | "general";

export type VoiceActionType =
  | "add_allergy"
  | "add_visit"
  | "update_visit_medicine"
  | "remove_visit_medicine";

export interface VoiceConversationTurn {
  role: "user" | "assistant";
  text: string;
}

export interface VoiceProposedAction {
  action_type: VoiceActionType;
  summary_text: string;
  hospital_name?: string | null;
  visit_date?: string | null;
  diagnosis?: string | null;
  allergies: string[];
  medicines: Medicine[];
  tests: MedicalTest[];
  target_visit_id?: number | null;
  old_medicine_name?: string | null;
  new_medicine_name?: string | null;
  new_dosage?: string | null;
  missing_fields: string[];
}

export interface VoiceAssistantResponse {
  intent: VoiceIntentType;
  language: Language;
  reply_text: string;
  requires_confirmation: boolean;
  proposed_action?: VoiceProposedAction | null;
  briefing?: DoctorBriefing | null;
  safety_alerts: SafetyAlert[];
  recalled_memory_used: boolean;
  navigation_target?: AppScreen | null;
  next_context?: Record<string, unknown> | null;
  disclaimer: string;
}

export interface VoiceConfirmRequest {
  confirmed: boolean;
  action_type: VoiceActionType;
  language: Language;
  hospital_name?: string | null;
  visit_date?: string | null;
  diagnosis?: string | null;
  allergies: string[];
  medicines: Medicine[];
  tests: MedicalTest[];
  target_visit_id?: number | null;
  old_medicine_name?: string | null;
  new_medicine_name?: string | null;
  new_dosage?: string | null;
}

export interface VoiceConfirmResponse {
  status: "saved" | "corrected" | "cancelled";
  message: string;
  saved_visit_id?: number | null;
  saved_allergies: string[];
  safety_alerts: SafetyAlert[];
}

export interface VoiceTranscribeResponse {
  transcript: string;
  language: Language;
  detected_language?: string | null;
  model: string;
  duration_seconds?: number | null;
}
