/**
 * CLI demo. Runs the full assessment for every seeded patient and prints a
 * care-team-style readout. This is the fastest way to see the engine work:
 *
 *   npm run demo
 *
 * It needs no API key (the AI summary falls back to a deterministic template).
 * Set ANTHROPIC_API_KEY to see the generative summaries instead.
 */

import { PATIENTS, ENTRIES, CARE_MINUTES } from "./data/seed.js";
import { assessPatient } from "./engine/assess.js";

const SEV_LABEL: Record<string, string> = {
  urgent: "[URGENT]",
  watch: "[WATCH] ",
  info: "[INFO]  ",
};

async function main() {
  console.log("=".repeat(70));
  console.log("Gut Health RPM Engine, care-team daily readout");
  console.log("=".repeat(70));

  for (const patient of PATIENTS) {
    const entries = ENTRIES[patient.patientId] ?? [];
    const minutes = CARE_MINUTES[patient.patientId] ?? 0;
    const a = await assessPatient(patient, entries, minutes);

    console.log(`\n${patient.firstName}  (${patient.condition})`);
    console.log("-".repeat(70));
    console.log(
      `  Window ${a.trend.windowDays}d   pain ${a.trend.avgPain}/10 (Δ${a.trend.painDelta})   ` +
        `bloating ${a.trend.avgBloating}/10   diarrhea ${a.trend.diarrheaDays}d   constipation ${a.trend.constipationDays}d`,
    );
    console.log("  Flags:");
    for (const f of a.flags) {
      console.log(`    ${SEV_LABEL[f.severity]} ${f.message}`);
    }
    console.log("  Billing:");
    console.log(`    RPM: ${a.billing.rpmEligible ? "ELIGIBLE" : "not eligible"} — ${a.billing.rpmReason}`);
    console.log(`    CCM: ${a.billing.ccmEligible ? "ELIGIBLE" : "not eligible"} — ${a.billing.ccmReason}`);
    if (a.billing.suggestedCodes.length) {
      console.log(`    Suggested codes: ${a.billing.suggestedCodes.join(", ")}`);
    }
    console.log("  Care-team summary (AI-drafted, human-reviewed):");
    console.log(`    ${a.careTeamSummary}`);
  }
  console.log("\n" + "=".repeat(70));
}

main();
