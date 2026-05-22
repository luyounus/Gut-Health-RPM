/**
 * Generative-AI care-team summary.
 *
 * This is the "LLM as an application feature" layer. It drafts a concise,
 * care-team-facing summary of a patient's period. Two design decisions matter
 * and are worth saying out loud in an interview:
 *
 *  1. The LLM summarizes; it never decides. All flags and billing come from the
 *     deterministic engine. The model gets the already-computed facts and turns
 *     them into readable prose. This keeps the clinical safety logic auditable
 *     and the model from inventing a recommendation.
 *
 *  2. It degrades gracefully. With no API key the function returns a clean
 *     template-built summary, so the product (and the test suite) works offline
 *     and never hard-depends on a third-party call in the request path.
 */

import type {
  ClinicalFlag,
  BillingEligibility,
  Patient,
  TrendSummary,
} from "../types/index.js";

export interface SummaryInput {
  patient: Patient;
  trend: TrendSummary;
  flags: ClinicalFlag[];
  billing: BillingEligibility;
}

/** Deterministic fallback used when no LLM is configured. */
export function templateSummary(input: SummaryInput): string {
  const { patient, trend, flags, billing } = input;
  const urgent = flags.filter((f) => f.severity === "urgent");
  const lead =
    urgent.length > 0
      ? `Needs attention: ${urgent.map((f) => f.message).join(" ")}`
      : `${patient.firstName} appears stable this period.`;

  const direction =
    trend.painDelta > 0
      ? `pain trending up (${trend.painDelta > 0 ? "+" : ""}${trend.painDelta})`
      : trend.painDelta < 0
        ? `pain trending down (${trend.painDelta})`
        : "pain steady";

  const billingNote = billing.rpmEligible
    ? `RPM billable (${billing.rpmDataDays} data days; codes ${billing.suggestedCodes.join(", ") || "n/a"}).`
    : `Not yet RPM billable: ${billing.rpmReason}`;

  return [
    lead,
    `Over the last ${trend.windowDays} days: avg pain ${trend.avgPain}/10, avg bloating ${trend.avgBloating}/10, ${direction}. Diarrhea on ${trend.diarrheaDays} day(s), constipation on ${trend.constipationDays}.`,
    billingNote,
  ].join(" ");
}

/**
 * Build the prompt we would send to the model. Kept separate so it is easy to
 * read and to test. Note the explicit instruction that the model must not add
 * clinical recommendations beyond the provided flags.
 */
export function buildPrompt(input: SummaryInput): string {
  const facts = {
    patient: { firstName: input.patient.firstName, condition: input.patient.condition },
    trend: input.trend,
    flags: input.flags,
    billing: {
      rpmEligible: input.billing.rpmEligible,
      rpmDataDays: input.billing.rpmDataDays,
      suggestedCodes: input.billing.suggestedCodes,
    },
  };
  return [
    "You are drafting a brief note for a clinical care team monitoring a chronic GI patient.",
    "Use ONLY the facts in the JSON below. Do not invent symptoms, numbers, or clinical advice beyond the flags provided.",
    "Write 2 to 4 sentences, plain and calm, lead with anything urgent.",
    "",
    JSON.stringify(facts, null, 2),
  ].join("\n");
}

/**
 * Generate the summary. Uses the Anthropic API if ANTHROPIC_API_KEY is set,
 * otherwise returns the deterministic template. The signature is async so the
 * caller does not change behavior between the two paths.
 */
export async function generateCareSummary(input: SummaryInput): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return templateSummary(input);
  }

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 300,
        messages: [{ role: "user", content: buildPrompt(input) }],
      }),
    });
    if (!res.ok) return templateSummary(input);
    const data: any = await res.json();
    const text = (data.content ?? [])
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text)
      .join("\n")
      .trim();
    return text || templateSummary(input);
  } catch {
    // Never let a model call break the care workflow.
    return templateSummary(input);
  }
}
