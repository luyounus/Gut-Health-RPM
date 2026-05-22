/**
 * Synthetic seed data. Three patients with realistic, distinct trajectories so
 * the demo shows the engine doing something meaningful:
 *
 *  - maya:  IBS-D, worsening flare, fully RPM eligible
 *  - david: GERD, stable and improving, RPM eligible
 *  - sara:  Crohn's, low engagement, NOT yet RPM eligible (under 16 days)
 *
 * All data is fabricated for demonstration. No real patient information.
 */

import type { Patient, SymptomEntry, BristolType } from "../types/index.js";

export const PATIENTS: Patient[] = [
  {
    patientId: "p_maya",
    firstName: "Maya",
    condition: "ibs_d",
    enrolledOn: "2026-04-01",
    carePlanGoals: ["Reduce flare frequency", "Identify trigger foods", "Improve urgency"],
  },
  {
    patientId: "p_david",
    firstName: "David",
    condition: "gerd",
    enrolledOn: "2026-03-15",
    carePlanGoals: ["Reduce reflux episodes", "Complete PPI taper"],
  },
  {
    patientId: "p_sara",
    firstName: "Sara",
    condition: "crohns",
    enrolledOn: "2026-04-20",
    carePlanGoals: ["Maintain remission", "Daily symptom logging"],
  },
];

function isoDate(daysAgo: number): string {
  const d = new Date("2026-05-22T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function entry(
  patientId: string,
  daysAgo: number,
  pain: number,
  bloating: number,
  bristol: BristolType,
  urgency: number,
  extra: Partial<SymptomEntry> = {},
): SymptomEntry {
  return {
    patientId,
    date: isoDate(daysAgo),
    abdominalPain: pain,
    bloating,
    bristolType: bristol,
    bowelMovements: bristol >= 6 ? 4 : 2,
    urgency,
    meals: 3,
    ...extra,
  };
}

// Maya: 28 days of data, second half clearly worse. RPM eligible.
const maya: SymptomEntry[] = [];
for (let d = 28; d >= 15; d--) {
  maya.push(entry("p_maya", d, 3, 4, 4, 2));
}
for (let d = 14; d >= 0; d--) {
  // worsening: more pain, more diarrhea, more urgency
  const pain = d <= 2 ? 8 : 6;
  maya.push(entry("p_maya", d, pain, 7, 6, 7));
}

// David: 20 days, improving and stable. RPM eligible.
const david: SymptomEntry[] = [];
for (let d = 20; d >= 0; d--) {
  const pain = d > 10 ? 4 : 2;
  david.push(entry("p_david", d, pain, 3, 4, 2));
}

// Sara: only 9 days of sparse logging. NOT RPM eligible. With weight loss flag.
const sara: SymptomEntry[] = [];
const saraDays = [12, 11, 9, 8, 6, 5, 3, 2, 0];
saraDays.forEach((d, i) => {
  sara.push(
    entry("p_sara", d, 4, 5, 6, 5, {
      weightKg: 62 - i * 0.5, // gradual loss across the period
    }),
  );
});

export const ENTRIES: Record<string, SymptomEntry[]> = {
  p_maya: maya,
  p_david: david,
  p_sara: sara,
};

/** Care-team minutes logged this month, per patient. */
export const CARE_MINUTES: Record<string, number> = {
  p_maya: 24,
  p_david: 18,
  p_sara: 12,
};
