/**
 * Core domain types for the Gut Health RPM Engine.
 *
 * Modeled on how a continuous-care platform like Salvo works: patients with
 * chronic GI conditions log symptoms daily through an app, a care team monitors
 * the stream, and qualifying activity is billed under Remote Patient Monitoring
 * (RPM) and Chronic Care Management (CCM) codes.
 */

export type GiCondition =
  | "ibs_d" // IBS with diarrhea
  | "ibs_c" // IBS with constipation
  | "ibs_m" // IBS mixed
  | "gerd"
  | "crohns"
  | "ulcerative_colitis"
  | "obesity_metabolic"
  | "functional_dyspepsia";

/**
 * The Bristol Stool Scale is the standard clinical instrument for stool form.
 * 1-2 = constipation, 3-4 = normal, 5-7 = loose/diarrhea.
 */
export type BristolType = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** A single day's patient-reported entry. This is the RPM data stream. */
export interface SymptomEntry {
  patientId: string;
  date: string; // ISO date, one entry per day
  abdominalPain: number; // 0-10 self-reported
  bloating: number; // 0-10
  bristolType: BristolType;
  bowelMovements: number; // count in the day
  urgency: number; // 0-10
  meals: number; // logged meals, a proxy for engagement
  weightKg?: number; // optional, relevant for metabolic patients
  notes?: string;
}

export interface Patient {
  patientId: string;
  firstName: string;
  condition: GiCondition;
  enrolledOn: string; // ISO date
  carePlanGoals: string[];
}

export type FlagSeverity = "info" | "watch" | "urgent";

export interface ClinicalFlag {
  severity: FlagSeverity;
  code: string;
  message: string;
}

export interface TrendSummary {
  windowDays: number;
  avgPain: number;
  avgBloating: number;
  avgUrgency: number;
  diarrheaDays: number;
  constipationDays: number;
  // change vs the previous window of equal length, positive means worsening
  painDelta: number;
  bloatingDelta: number;
}

/**
 * RPM/CCM billing eligibility. RPM device/data codes (e.g. CPT 99454) generally
 * require at least 16 days of readings in a 30-day period. CCM (e.g. 99490)
 * requires at least 20 minutes of care-team time in a calendar month. This is
 * the revenue mechanic the platform runs on, so it has to be computed exactly.
 */
export interface BillingEligibility {
  rpmDataDays: number;
  rpmEligible: boolean; // >= 16 days of readings in the period
  rpmReason: string;
  ccmMinutes: number;
  ccmEligible: boolean; // >= 20 minutes of care time
  ccmReason: string;
  suggestedCodes: string[];
}

export interface PatientAssessment {
  patient: Patient;
  periodStart: string;
  periodEnd: string;
  trend: TrendSummary;
  flags: ClinicalFlag[];
  billing: BillingEligibility;
  careTeamSummary: string; // generative-AI drafted, human reviewed
}
