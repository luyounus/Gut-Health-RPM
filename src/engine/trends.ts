/**
 * Trend analysis. Turns a raw stream of daily symptom entries into the
 * clinically meaningful aggregates a care team actually looks at.
 *
 * Everything here is pure and deterministic, which is what makes it testable
 * and safe to put under a billing decision.
 */

import type { SymptomEntry, TrendSummary } from "../types/index.js";

function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Bristol 6-7 indicates diarrhea; 1-2 indicates constipation. */
export function isDiarrheaDay(e: SymptomEntry): boolean {
  return e.bristolType >= 6;
}

export function isConstipationDay(e: SymptomEntry): boolean {
  return e.bristolType <= 2;
}

/**
 * Summarize a window of entries, comparing it to the immediately preceding
 * window of equal length so the care team sees direction, not just a snapshot.
 *
 * entries must be sorted ascending by date. windowDays is the size of the
 * current window; the previous window is the equal-length span before it.
 */
export function summarizeTrend(
  entries: SymptomEntry[],
  windowDays: number,
): TrendSummary {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const current = sorted.slice(-windowDays);
  const previous = sorted.slice(-2 * windowDays, -windowDays);

  const avgPain = round1(mean(current.map((e) => e.abdominalPain)));
  const avgBloating = round1(mean(current.map((e) => e.bloating)));
  const avgUrgency = round1(mean(current.map((e) => e.urgency)));

  const prevPain = mean(previous.map((e) => e.abdominalPain));
  const prevBloating = mean(previous.map((e) => e.bloating));

  return {
    windowDays,
    avgPain,
    avgBloating,
    avgUrgency,
    diarrheaDays: current.filter(isDiarrheaDay).length,
    constipationDays: current.filter(isConstipationDay).length,
    painDelta: round1(avgPain - prevPain),
    bloatingDelta: round1(avgBloating - prevBloating),
  };
}
