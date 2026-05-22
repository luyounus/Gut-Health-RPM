/**
 * Billing eligibility. The revenue mechanic of a continuous-care platform.
 *
 * RPM and CCM are real Medicare/commercial billing pathways with specific
 * thresholds. Getting this exactly right is what lets the clinic actually get
 * reimbursed, so it is pure, deterministic, and tested.
 *
 * The threshold rules modeled here (simplified for the demo):
 *   - RPM device/data supply (CPT 99454): >= 16 days of readings in 30 days.
 *   - RPM treatment management (CPT 99457): first 20 minutes of care-team time.
 *   - CCM (CPT 99490): >= 20 minutes of clinical staff time in a calendar month.
 * These thresholds are the kind of detail a clinical-billing teammate will check
 * you on, so the code states them explicitly rather than burying magic numbers.
 */

import type { BillingEligibility, SymptomEntry } from "../types/index.js";

const RPM_MIN_DATA_DAYS = 16;
const RPM_MGMT_MIN_MINUTES = 20;
const CCM_MIN_MINUTES = 20;

/**
 * Count distinct calendar days with at least one reading. RPM counts days with
 * data, not number of readings, so two entries on one day still count once.
 */
export function countDataDays(entries: SymptomEntry[]): number {
  const days = new Set(entries.map((e) => e.date));
  return days.size;
}

export function computeBilling(
  entries: SymptomEntry[],
  careTeamMinutes: number,
): BillingEligibility {
  const rpmDataDays = countDataDays(entries);
  const rpmEligible = rpmDataDays >= RPM_MIN_DATA_DAYS;

  const ccmEligible = careTeamMinutes >= CCM_MIN_MINUTES;

  const suggestedCodes: string[] = [];
  if (rpmEligible) {
    suggestedCodes.push("99454"); // device supply with >=16 days data
    if (careTeamMinutes >= RPM_MGMT_MIN_MINUTES) {
      suggestedCodes.push("99457"); // RPM treatment management, first 20 min
    }
  }
  if (ccmEligible) {
    suggestedCodes.push("99490"); // CCM, first 20 min in the month
  }

  return {
    rpmDataDays,
    rpmEligible,
    rpmReason: rpmEligible
      ? `${rpmDataDays} data days meets the ${RPM_MIN_DATA_DAYS}-day RPM minimum.`
      : `${rpmDataDays} data days is below the ${RPM_MIN_DATA_DAYS}-day RPM minimum. ${
          RPM_MIN_DATA_DAYS - rpmDataDays
        } more day(s) of logging needed.`,
    ccmMinutes: careTeamMinutes,
    ccmEligible,
    ccmReason: ccmEligible
      ? `${careTeamMinutes} minutes meets the ${CCM_MIN_MINUTES}-minute CCM minimum.`
      : `${careTeamMinutes} minutes is below the ${CCM_MIN_MINUTES}-minute CCM minimum.`,
    suggestedCodes,
  };
}
