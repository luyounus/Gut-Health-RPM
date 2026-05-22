/**
 * Clinical flagging. Rules that decide when a care team should pay attention.
 *
 * These are intentionally conservative and explainable. In a real product the
 * thresholds would be set with the clinical team and validated, but the shape
 * is the point: deterministic rules a clinician can read, audit, and trust,
 * with the LLM used only to summarize, never to make the safety call.
 */

import type {
  ClinicalFlag,
  GiCondition,
  SymptomEntry,
  TrendSummary,
} from "../types/index.js";
import { isDiarrheaDay } from "./trends.js";

const URGENT_PAIN = 8;
const RED_FLAG_WEIGHT_LOSS_PCT = 5; // >=5% unintentional loss is a clinical red flag

/**
 * Evaluate flags for a patient over a window of entries plus the computed trend.
 * entries must be sorted ascending by date.
 */
export function evaluateFlags(
  condition: GiCondition,
  entries: SymptomEntry[],
  trend: TrendSummary,
): ClinicalFlag[] {
  const flags: ClinicalFlag[] = [];
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));

  // Severe pain on the most recent day.
  const latest = sorted[sorted.length - 1];
  if (latest && latest.abdominalPain >= URGENT_PAIN) {
    flags.push({
      severity: "urgent",
      code: "SEVERE_PAIN",
      message: `Reported severe abdominal pain (${latest.abdominalPain}/10) on ${latest.date}. Recommend same-day care-team outreach.`,
    });
  }

  // Sustained worsening pain trend. Only meaningful when there is a real prior
  // window to compare against, otherwise a new patient looks falsely worsening.
  const hasPriorWindow = sorted.length >= trend.windowDays * 2;
  if (hasPriorWindow && trend.painDelta >= 2) {
    flags.push({
      severity: "watch",
      code: "PAIN_WORSENING",
      message: `Average pain rose ${trend.painDelta} points versus the prior ${trend.windowDays}-day window. Trend is worsening.`,
    });
  }

  // Persistent diarrhea, dehydration and flare risk, worse for IBD.
  const diarrheaShare = trend.diarrheaDays / trend.windowDays;
  if (diarrheaShare >= 0.5) {
    const isIbd = condition === "crohns" || condition === "ulcerative_colitis";
    flags.push({
      severity: isIbd ? "urgent" : "watch",
      code: "PERSISTENT_DIARRHEA",
      message: `Diarrhea on ${trend.diarrheaDays} of the last ${trend.windowDays} days. ${
        isIbd
          ? "For an IBD patient this raises flare and dehydration risk; prioritize review."
          : "Monitor hydration and review triggers."
      }`,
    });
  }

  // Unintentional weight loss for metabolic and IBD patients.
  const withWeight = sorted.filter(
    (e): e is SymptomEntry & { weightKg: number } => typeof e.weightKg === "number",
  );
  if (withWeight.length >= 2) {
    const first = withWeight[0].weightKg;
    const last = withWeight[withWeight.length - 1].weightKg;
    const pctChange = ((last - first) / first) * 100;
    if (pctChange <= -RED_FLAG_WEIGHT_LOSS_PCT) {
      flags.push({
        severity: "urgent",
        code: "RAPID_WEIGHT_LOSS",
        message: `Weight down ${Math.abs(Math.round(pctChange))}% over the period. Unintentional rapid loss is a red flag; escalate to the physician.`,
      });
    }
  }

  // Engagement, an RPM patient who stops logging is a retention and billing risk.
  const loggedDays = sorted.length;
  if (loggedDays > 0 && loggedDays < trend.windowDays * 0.5) {
    flags.push({
      severity: "info",
      code: "LOW_ENGAGEMENT",
      message: `Only ${loggedDays} entries in the window. Engagement is low; a check-in may keep the patient on track and protect RPM eligibility.`,
    });
  }

  if (flags.length === 0) {
    flags.push({
      severity: "info",
      code: "STABLE",
      message: "No threshold crossed this period. Symptoms appear stable.",
    });
  }

  // urgent first, then watch, then info
  const order = { urgent: 0, watch: 1, info: 2 } as const;
  return flags.sort((a, b) => order[a.severity] - order[b.severity]);
}
