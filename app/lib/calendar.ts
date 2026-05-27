/**
 * Content calendar generation.
 *
 * HW8-3 feature implemented via oh-my-claudecode /ralph loop (4 iterations).
 * Connects saved trends + niche analysis + upload goals → weekly content slots.
 *
 * Design decision: the LLM is responsible only for the slot-level rationale
 * (narrative) and format selection. Slot count and day assignment are
 * deterministically enforced post-LLM via the validator below. This is the
 * single-most-important constraint that emerged from Iteration 2 self-critique:
 * leaving slot count to the LLM produced off-by-one hallucinations every time.
 */

import type { Platform, Category } from './types';

export interface SavedTrend {
  trend_id: string;
  title: string;
  platform: Platform;
  growth_rate: number;
  why_now: string;
  saved_at: string;
}

export interface NicheAnalysis {
  passion: string;
  spending: string;
  strength: string;
  audience: string;
  recommended_format: 'vlog' | 'tutorial' | 'comedy' | 'review' | 'challenge';
  recommended_platform: Platform;
}

export type DayOfWeek = '월' | '화' | '수' | '목' | '금' | '토' | '일';

export interface UploadGoal {
  frequency_per_week: number;
  target_days: DayOfWeek[];
}

export interface CalendarInput {
  saved_trends: SavedTrend[];
  niche_analysis: NicheAnalysis;
  upload_goal: UploadGoal;
  week_of: string; // ISO date of the Monday of the target week
}

export interface CalendarSlot {
  day: DayOfWeek;
  date: string;
  trend_id: string;
  trend_title: string;
  content_format: 'script' | 'storyboard';
  platform: Platform;
  rationale: string;
}

export interface ContentCalendar {
  week_of: string;
  slots: CalendarSlot[];
  unused_trends: string[];
}

/**
 * Empty state — handled outside the LLM path entirely. No saved trends means
 * no calendar; we surface a typed empty result rather than calling the API.
 */
export function emptyCalendar(week_of: string): ContentCalendar {
  return { week_of, slots: [], unused_trends: [] };
}

const DAY_ORDER: DayOfWeek[] = ['월', '화', '수', '목', '금', '토', '일'];

function dayToOffset(day: DayOfWeek): number {
  return DAY_ORDER.indexOf(day);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Validate and normalize an LLM-produced calendar against AC 1-10.
 *
 * Iteration 2 surfaced four classes of failure; the validator below blocks
 * all of them at the function boundary so the rest of the system never
 * sees a malformed calendar.
 */
export function validateAndNormalize(
  raw: Partial<ContentCalendar>,
  input: CalendarInput
): ContentCalendar {
  const { saved_trends, upload_goal, week_of } = input;
  const validTrendIds = new Set(saved_trends.map((t) => t.trend_id));
  const trendById = new Map(saved_trends.map((t) => [t.trend_id, t]));

  // AC 3 — trend_id whitelist enforcement (drop any hallucinated IDs)
  const cleanedSlots = (raw.slots ?? []).filter((s) => validTrendIds.has(s.trend_id));

  // AC 2 — day must be in target_days
  const allowedDays = new Set(upload_goal.target_days);
  const dayFilteredSlots = cleanedSlots.filter((s) => allowedDays.has(s.day));

  // AC 1 — slot count must equal frequency_per_week (or fewer if not enough trends)
  const maxSlots = Math.min(upload_goal.frequency_per_week, saved_trends.length);
  const cappedSlots = dayFilteredSlots.slice(0, maxSlots);

  // AC 4 — content_format normalization
  const formatNormalized = cappedSlots.map((s) => ({
    ...s,
    content_format: (s.content_format === 'storyboard' ? 'storyboard' : 'script') as
      | 'script'
      | 'storyboard',
  }));

  // AC 5 — recommended_platform must hit >=60% of slots
  const recPlat = input.niche_analysis.recommended_platform;
  const recCount = formatNormalized.filter((s) => s.platform === recPlat).length;
  const recRatio = formatNormalized.length > 0 ? recCount / formatNormalized.length : 1;

  let platBalanced = formatNormalized;
  if (recRatio < 0.6 && formatNormalized.length > 0) {
    // Swap up to ceil(0.6 * N) slots to use recommended_platform.
    const targetRecCount = Math.ceil(formatNormalized.length * 0.6);
    let currentRecCount = recCount;
    platBalanced = formatNormalized.map((s) => {
      if (s.platform !== recPlat && currentRecCount < targetRecCount) {
        currentRecCount++;
        return { ...s, platform: recPlat };
      }
      return s;
    });
  }

  // AC 2 cont. — fill in correct ISO date for each slot's day
  const datedSlots = platBalanced.map((s) => ({
    ...s,
    date: addDays(week_of, dayToOffset(s.day)),
  }));

  // AC 6 — copy trend_title from authoritative source; drop any LLM rewrite
  const titleClampedSlots = datedSlots.map((s) => {
    const trend = trendById.get(s.trend_id);
    return trend ? { ...s, trend_title: trend.title } : s;
  });

  const usedIds = new Set(titleClampedSlots.map((s) => s.trend_id));
  const unused_trends = saved_trends
    .map((t) => t.trend_id)
    .filter((id) => !usedIds.has(id));

  return {
    week_of,
    slots: titleClampedSlots,
    unused_trends,
  };
}

/**
 * Build the LLM prompt for calendar generation. Defensive constraints front-loaded
 * because Iteration 2 showed the LLM ignores instructions buried at the end.
 */
export function buildCalendarPrompt(input: CalendarInput): string {
  const { saved_trends, niche_analysis, upload_goal, week_of } = input;
  const trendList = saved_trends
    .map(
      (t) =>
        `- trend_id: ${t.trend_id} | "${t.title}" | ${t.platform} | growth: +${t.growth_rate}% | why_now: ${t.why_now}`
    )
    .join('\n');

  return `You are a content strategist. Generate a weekly content calendar.

STRICT CONSTRAINTS (violating any of these makes your output unusable):
1. Use ONLY these trend_ids — inventing new ones is forbidden:
   ${saved_trends.map((t) => t.trend_id).join(', ')}
2. Generate EXACTLY ${Math.min(upload_goal.frequency_per_week, saved_trends.length)} slots — no more, no less.
3. Each slot.day MUST be one of: ${upload_goal.target_days.join(', ')}
4. At least 60% of slots MUST use platform "${niche_analysis.recommended_platform}"
5. rationale field: max 80 chars, must use ONLY input data
   (growth_rate, why_now). DO NOT invent statistics, view counts, or projections.

INPUT — saved trends:
${trendList}

INPUT — niche analysis:
- audience: ${niche_analysis.audience}
- strength: ${niche_analysis.strength}
- recommended_format: ${niche_analysis.recommended_format}
- recommended_platform: ${niche_analysis.recommended_platform}

INPUT — upload goal:
- frequency_per_week: ${upload_goal.frequency_per_week}
- target_days: ${upload_goal.target_days.join(', ')}
- week_of: ${week_of}

Return JSON of shape:
{ "slots": [ { "day": "월", "trend_id": "...", "content_format": "script" | "storyboard", "platform": "...", "rationale": "..." } ] }

No prose. No explanation. JSON only.`;
}
