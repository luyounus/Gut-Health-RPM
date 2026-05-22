/**
 * Assessment orchestrator. Runs the full care loop for one patient:
 * trend -> flags -> billing -> AI summary, into a single assessment object.
 */

import type {
  PatientAssessment,
  Patient,
  SymptomEntry,
} from "../types/index.js";
import { summarizeTrend } from "./trends.js";
import { evaluateFlags } from "./flags.js";
import { computeBilling } from "./billing.js";
import { generateCareSummary } from "../ai/summary.js";

export async function assessPatient(
  patient: Patient,
  entries: SymptomEntry[],
  careTeamMinutes: number,
  windowDays = 14,
): Promise<PatientAssessment> {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const trend = summarizeTrend(sorted, windowDays);
  const flags = evaluateFlags(patient.condition, sorted, trend);
  const billing = computeBilling(sorted, careTeamMinutes);
  const careTeamSummary = await generateCareSummary({
    patient,
    trend,
    flags,
    billing,
  });

  const periodStart = sorted.length ? sorted[0].date : "";
  const periodEnd = sorted.length ? sorted[sorted.length - 1].date : "";

  return {
    patient,
    periodStart,
    periodEnd,
    trend,
    flags,
    billing,
    careTeamSummary,
  };
}
