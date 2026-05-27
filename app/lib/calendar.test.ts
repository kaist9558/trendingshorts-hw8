import { describe, it, expect } from 'vitest';
import {
  emptyCalendar,
  validateAndNormalize,
  buildCalendarPrompt,
  type CalendarInput,
  type SavedTrend,
  type NicheAnalysis,
  type UploadGoal,
  type CalendarSlot,
  type ContentCalendar,
} from './calendar';

const trends: SavedTrend[] = [
  { trend_id: 't1', title: '출근길 5분 루틴', platform: 'instagram', growth_rate: 312, why_now: '5월 출근시간 +7분', saved_at: '2026-05-26T08:00:00Z' },
  { trend_id: 't2', title: '커피값 절약', platform: 'instagram', growth_rate: 480, why_now: '짠테크 트렌드', saved_at: '2026-05-26T09:00:00Z' },
  { trend_id: 't3', title: '점심 도시락', platform: 'instagram', growth_rate: 92, why_now: '직장맘 도시락 수요', saved_at: '2026-05-26T10:00:00Z' },
  { trend_id: 't4', title: '홈카페 라떼', platform: 'tiktok', growth_rate: 64, why_now: '주말 콘텐츠', saved_at: '2026-05-26T11:00:00Z' },
  { trend_id: 't5', title: '2010 음악', platform: 'tiktok', growth_rate: 188, why_now: '뉴트로 붐', saved_at: '2026-05-26T12:00:00Z' },
];

const niche: NicheAnalysis = {
  passion: '도시락',
  spending: '식재료',
  strength: '간단 레시피',
  audience: '직장맘',
  recommended_format: 'tutorial',
  recommended_platform: 'instagram',
};

const goal3: UploadGoal = {
  frequency_per_week: 3,
  target_days: ['월', '수', '금'],
};

const input3: CalendarInput = {
  saved_trends: trends,
  niche_analysis: niche,
  upload_goal: goal3,
  week_of: '2026-05-25', // Monday
};

describe('emptyCalendar', () => {
  it('returns empty slots and unused_trends', () => {
    const result = emptyCalendar('2026-05-25');
    expect(result.slots).toEqual([]);
    expect(result.unused_trends).toEqual([]);
    expect(result.week_of).toBe('2026-05-25');
  });
});

describe('validateAndNormalize — AC 1: slot count', () => {
  it('caps slots at frequency_per_week even when LLM returns more', () => {
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '수', date: '', trend_id: 't2', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '금', date: '', trend_id: 't3', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '월', date: '', trend_id: 't4', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' }, // overflow
      ],
    };
    const result = validateAndNormalize(raw, input3);
    expect(result.slots.length).toBe(3);
  });

  it('caps slots at saved_trends.length when fewer trends than frequency', () => {
    const fewTrends: CalendarInput = { ...input3, saved_trends: trends.slice(0, 2) };
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '수', date: '', trend_id: 't2', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, fewTrends);
    expect(result.slots.length).toBe(2);
  });
});

describe('validateAndNormalize — AC 2: day filtering', () => {
  it('drops slots whose day is not in target_days', () => {
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '화', date: '', trend_id: 't2', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' }, // not in [월,수,금]
        { day: '수', date: '', trend_id: 't3', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, input3);
    expect(result.slots.every((s) => goal3.target_days.includes(s.day))).toBe(true);
    expect(result.slots.length).toBeLessThanOrEqual(2);
  });

  it('assigns correct ISO date based on week_of + day offset', () => {
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '수', date: '', trend_id: 't2', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '금', date: '', trend_id: 't3', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, input3);
    expect(result.slots[0].date).toBe('2026-05-25'); // Mon
    expect(result.slots[1].date).toBe('2026-05-27'); // Wed
    expect(result.slots[2].date).toBe('2026-05-29'); // Fri
  });
});

describe('validateAndNormalize — AC 3: trend_id whitelist (anti-hallucination)', () => {
  it('drops slots with trend_ids not in saved_trends', () => {
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '수', date: '', trend_id: 'hallucinated_x99', trend_title: 'AI invented this', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '금', date: '', trend_id: 't3', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, input3);
    expect(result.slots.every((s) => ['t1', 't2', 't3', 't4', 't5'].includes(s.trend_id))).toBe(true);
    expect(result.slots.find((s) => s.trend_id === 'hallucinated_x99')).toBeUndefined();
  });
});

describe('validateAndNormalize — AC 4: content_format normalization', () => {
  it('coerces invalid content_format values to "script"', () => {
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'movie' as 'script', platform: 'instagram', rationale: '' },
        { day: '수', date: '', trend_id: 't2', trend_title: '', content_format: 'storyboard', platform: 'instagram', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, input3);
    expect(result.slots[0].content_format).toBe('script');
    expect(result.slots[1].content_format).toBe('storyboard');
  });
});

describe('validateAndNormalize — AC 5: recommended_platform 60% floor', () => {
  it('swaps platforms when recommended_platform usage <60%', () => {
    // All 3 slots on tiktok, but recommended is instagram → at least 2 must be swapped
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'script', platform: 'tiktok', rationale: '' },
        { day: '수', date: '', trend_id: 't2', trend_title: '', content_format: 'script', platform: 'tiktok', rationale: '' },
        { day: '금', date: '', trend_id: 't3', trend_title: '', content_format: 'script', platform: 'tiktok', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, input3);
    const igCount = result.slots.filter((s) => s.platform === 'instagram').length;
    expect(igCount).toBeGreaterThanOrEqual(2); // ceil(0.6 * 3) = 2
  });

  it('leaves slots alone when recommended_platform already >=60%', () => {
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '수', date: '', trend_id: 't2', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '금', date: '', trend_id: 't3', trend_title: '', content_format: 'script', platform: 'tiktok', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, input3);
    const tiktokSlot = result.slots.find((s) => s.day === '금');
    expect(tiktokSlot?.platform).toBe('tiktok'); // not swapped
  });
});

describe('validateAndNormalize — AC 6: trend_title clamped to source', () => {
  it('overwrites LLM-modified trend_title with original from saved_trends', () => {
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: 'AI가 멋대로 바꾼 제목', content_format: 'script', platform: 'instagram', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, input3);
    expect(result.slots[0].trend_title).toBe('출근길 5분 루틴'); // original
  });
});

describe('validateAndNormalize — unused_trends accounting', () => {
  it('lists saved trends that did not make it into the calendar', () => {
    const raw: Partial<ContentCalendar> = {
      slots: [
        { day: '월', date: '', trend_id: 't1', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '수', date: '', trend_id: 't2', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
        { day: '금', date: '', trend_id: 't3', trend_title: '', content_format: 'script', platform: 'instagram', rationale: '' },
      ],
    };
    const result = validateAndNormalize(raw, input3);
    expect(result.unused_trends).toEqual(['t4', 't5']);
  });
});

describe('buildCalendarPrompt', () => {
  it('includes all trend_ids as a whitelist', () => {
    const prompt = buildCalendarPrompt(input3);
    expect(prompt).toContain('t1, t2, t3, t4, t5');
  });

  it('embeds the exact slot count constraint', () => {
    const prompt = buildCalendarPrompt(input3);
    expect(prompt).toContain('EXACTLY 3 slots');
  });

  it('warns against inventing statistics', () => {
    const prompt = buildCalendarPrompt(input3);
    expect(prompt).toMatch(/DO NOT invent statistics/i);
  });

  it('reduces requested slot count when saved_trends are fewer than frequency', () => {
    const fewTrends: CalendarInput = { ...input3, saved_trends: trends.slice(0, 2) };
    const prompt = buildCalendarPrompt(fewTrends);
    expect(prompt).toContain('EXACTLY 2 slots');
  });
});
