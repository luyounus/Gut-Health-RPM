/**
 * Test suite. Uses the Node built-in test runner, no extra dependencies.
 * Run with: npm test
 *
 * The engine is pure and deterministic, so these tests pin the clinically and
 * financially important behavior: trend math, flag thresholds, and the exact
 * RPM/CCM eligibility rules.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { summarizeTrend, isDiarrheaDay, isConstipationDay } from "../src/engine/trends.js";
import { evaluateFlags } from "../src/engine/flags.js";
import { computeBilling, countDataDays } from "../src/engine/billing.js";
import { templateSummary, buildPrompt } from "../src/ai/summary.js";
import { assessPatient } from "../src/engine/assess.js";
import { PATIENTS, ENTRIES, CARE_MINUTES } from "../src/data/seed.js";
import type { SymptomEntry, BristolType } from "../src/types/index.js";

function mkEntry(date: string, pain: number, bristol: BristolType, extra: Partial<SymptomEntry> = {}): SymptomEntry {
  return {
    patientId: "t",
    date,
    abdominalPain: pain,
    bloating: 3,
    bristolType: bristol,
    bowelMovements: 2,
    urgency: 2,
    meals: 3,
    ...extra,
  };
}

test("bristol classification", () => {
  assert.equal(isDiarrheaDay(mkEntry("2026-05-01", 1, 7)), true);
  assert.equal(isDiarrheaDay(mkEntry("2026-05-01", 1, 4)), false);
  assert.equal(isConstipationDay(mkEntry("2026-05-01", 1, 1)), true);
  assert.equal(isConstipationDay(mkEntry("2026-05-01", 1, 4)), false);
});

test("trend computes averages and delta vs prior window", () => {
  // prior window pain ~3, current window pain ~6 -> delta +3
  const entries: SymptomEntry[] = [];
  for (let i = 0; i < 4; i++) entries.push(mkEntry(`2026-05-0${i + 1}`, 3, 4));
  for (let i = 4; i < 8; i++) entries.push(mkEntry(`2026-05-0${i + 1}`, 6, 6));
  const trend = summarizeTrend(entries, 4);
  assert.equal(trend.avgPain, 6);
  assert.equal(trend.painDelta, 3);
  assert.equal(trend.diarrheaDays, 4); // bristol 6 in current window
});

test("severe pain on latest day raises an urgent flag", () => {
  const entries = [mkEntry("2026-05-01", 4, 4), mkEntry("2026-05-02", 9, 4)];
  const trend = summarizeTrend(entries, 2);
  const flags = evaluateFlags("ibs_d", entries, trend);
  assert.ok(flags.some((f) => f.code === "SEVERE_PAIN" && f.severity === "urgent"));
});

test("persistent diarrhea is urgent for IBD but watch for IBS", () => {
  const entries = [
    mkEntry("2026-05-01", 4, 7),
    mkEntry("2026-05-02", 4, 7),
  ];
  const trend = summarizeTrend(entries, 2);
  const ibd = evaluateFlags("crohns", entries, trend);
  const ibs = evaluateFlags("ibs_d", entries, trend);
  assert.equal(ibd.find((f) => f.code === "PERSISTENT_DIARRHEA")?.severity, "urgent");
  assert.equal(ibs.find((f) => f.code === "PERSISTENT_DIARRHEA")?.severity, "watch");
});

test("rapid weight loss raises an urgent flag", () => {
  const entries = [
    mkEntry("2026-05-01", 3, 4, { weightKg: 80 }),
    mkEntry("2026-05-10", 3, 4, { weightKg: 75 }), // >5% loss
  ];
  const trend = summarizeTrend(entries, 2);
  const flags = evaluateFlags("obesity_metabolic", entries, trend);
  assert.ok(flags.some((f) => f.code === "RAPID_WEIGHT_LOSS" && f.severity === "urgent"));
});

test("stable patient gets a single info flag", () => {
  // need a prior window of equal length so painDelta is 0, not a false rise from 0
  const entries = [
    mkEntry("2026-05-01", 2, 4),
    mkEntry("2026-05-02", 2, 4),
    mkEntry("2026-05-03", 2, 4),
    mkEntry("2026-05-04", 2, 4),
  ];
  const trend = summarizeTrend(entries, 2);
  const flags = evaluateFlags("gerd", entries, trend);
  assert.equal(flags.length, 1);
  assert.equal(flags[0].code, "STABLE");
});

test("data days counts distinct calendar days, not readings", () => {
  const entries = [
    mkEntry("2026-05-01", 2, 4),
    mkEntry("2026-05-01", 5, 6), // same day, second reading
    mkEntry("2026-05-02", 2, 4),
  ];
  assert.equal(countDataDays(entries), 2);
});

test("RPM eligibility requires 16 data days", () => {
  const under = Array.from({ length: 15 }, (_, i) =>
    mkEntry(`2026-05-${String(i + 1).padStart(2, "0")}`, 2, 4),
  );
  const over = Array.from({ length: 16 }, (_, i) =>
    mkEntry(`2026-05-${String(i + 1).padStart(2, "0")}`, 2, 4),
  );
  assert.equal(computeBilling(under, 0).rpmEligible, false);
  assert.equal(computeBilling(over, 0).rpmEligible, true);
});

test("CCM eligibility requires 20 care minutes and suggests 99490", () => {
  const entries = [mkEntry("2026-05-01", 2, 4)];
  assert.equal(computeBilling(entries, 19).ccmEligible, false);
  const billed = computeBilling(entries, 20);
  assert.equal(billed.ccmEligible, true);
  assert.ok(billed.suggestedCodes.includes("99490"));
});

test("RPM management code 99457 only when both data days and minutes met", () => {
  const sixteen = Array.from({ length: 16 }, (_, i) =>
    mkEntry(`2026-05-${String(i + 1).padStart(2, "0")}`, 2, 4),
  );
  const withMgmt = computeBilling(sixteen, 25);
  assert.ok(withMgmt.suggestedCodes.includes("99454"));
  assert.ok(withMgmt.suggestedCodes.includes("99457"));
});

test("template summary leads with urgent issues", () => {
  const patient = PATIENTS[0];
  const entries = ENTRIES[patient.patientId];
  const trend = summarizeTrend(entries, 14);
  const flags = evaluateFlags(patient.condition, entries, trend);
  const billing = computeBilling(entries, 24);
  const summary = templateSummary({ patient, trend, flags, billing });
  assert.match(summary, /attention|stable/i);
});

test("prompt forbids inventing advice", () => {
  const patient = PATIENTS[0];
  const trend = summarizeTrend(ENTRIES[patient.patientId], 14);
  const flags = evaluateFlags(patient.condition, ENTRIES[patient.patientId], trend);
  const billing = computeBilling(ENTRIES[patient.patientId], 24);
  const prompt = buildPrompt({ patient, trend, flags, billing });
  assert.match(prompt, /do not invent/i);
});

test("end to end: Maya is worsening and RPM eligible", async () => {
  const patient = PATIENTS.find((p) => p.patientId === "p_maya")!;
  const a = await assessPatient(patient, ENTRIES.p_maya, CARE_MINUTES.p_maya);
  assert.equal(a.billing.rpmEligible, true);
  assert.ok(a.flags.some((f) => f.severity === "urgent" || f.code === "PAIN_WORSENING"));
});

test("end to end: Sara is not RPM eligible (sparse logging)", async () => {
  const patient = PATIENTS.find((p) => p.patientId === "p_sara")!;
  const a = await assessPatient(patient, ENTRIES.p_sara, CARE_MINUTES.p_sara);
  assert.equal(a.billing.rpmEligible, false);
});
