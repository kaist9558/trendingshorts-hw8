import { describe, it, expect } from 'vitest';
import { deriveLifecycle, mapCategory, PLATFORM_LABEL } from './utils';

describe('deriveLifecycle', () => {
  it('returns "rising" for engagement >= 100', () => {
    expect(deriveLifecycle(100)).toBe('rising');
    expect(deriveLifecycle(150)).toBe('rising');
    expect(deriveLifecycle(999)).toBe('rising');
  });

  it('returns "peak" for engagement 30~99', () => {
    expect(deriveLifecycle(30)).toBe('peak');
    expect(deriveLifecycle(50)).toBe('peak');
    expect(deriveLifecycle(99)).toBe('peak');
  });

  it('returns "fading" for engagement < 30', () => {
    expect(deriveLifecycle(0)).toBe('fading');
    expect(deriveLifecycle(15)).toBe('fading');
    expect(deriveLifecycle(29)).toBe('fading');
  });

  it('handles boundary values correctly', () => {
    // The boundaries 100 and 30 should belong to "rising" and "peak" respectively
    expect(deriveLifecycle(99.9)).toBe('peak');
    expect(deriveLifecycle(100)).toBe('rising');
    expect(deriveLifecycle(29.9)).toBe('fading');
    expect(deriveLifecycle(30)).toBe('peak');
  });

  it('handles negative and zero engagement gracefully', () => {
    // Negative engagement shouldn't happen in practice, but the function should
    // not throw; documents current behaviour.
    expect(deriveLifecycle(0)).toBe('fading');
    expect(deriveLifecycle(-5)).toBe('fading');
  });
});

describe('mapCategory', () => {
  it('maps known Korean categories', () => {
    expect(mapCategory('먹방')).toBe('food');
    expect(mapCategory('요리')).toBe('food');
    expect(mapCategory('뷰티')).toBe('beauty');
    expect(mapCategory('게임')).toBe('gaming');
    expect(mapCategory('운동')).toBe('fitness');
    expect(mapCategory('음악')).toBe('art');
    expect(mapCategory('테크')).toBe('edu');
  });

  it('falls back to "lifestyle" for unknown categories', () => {
    expect(mapCategory('알수없음')).toBe('lifestyle');
    expect(mapCategory('')).toBe('lifestyle');
    expect(mapCategory('random_string')).toBe('lifestyle');
  });

  it('maps multiple lifestyle-adjacent categories consistently', () => {
    expect(mapCategory('펫')).toBe('lifestyle');
    expect(mapCategory('일상 브이로그')).toBe('lifestyle');
    expect(mapCategory('여행')).toBe('lifestyle');
  });

  it('treats Korean labels as case-sensitive — exact match only', () => {
    // Hangul has no concept of case, but we document that we don't do fuzzy match.
    expect(mapCategory(' 먹방')).toBe('lifestyle'); // leading space
    expect(mapCategory('먹방 ')).toBe('lifestyle'); // trailing space
  });
});

describe('PLATFORM_LABEL', () => {
  it('exposes the expected platform display names', () => {
    expect(PLATFORM_LABEL.youtube).toBe('SHORTS');
    expect(PLATFORM_LABEL.tiktok).toBe('TIKTOK');
    expect(PLATFORM_LABEL.instagram).toBe('REELS');
  });
});
