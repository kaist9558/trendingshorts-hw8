import { describe, it, expect } from 'vitest';
import { getFollowerBucket, getPeerActivity } from './peerActivity';
import type { Trend } from './types';

const makeTrend = (overrides: Partial<Trend> = {}): Pick<Trend, 'id' | 'growth' | 'lifecycle'> => ({
  id: 1,
  growth: 100,
  lifecycle: 'rising',
  ...overrides,
});

describe('getFollowerBucket', () => {
  it('classifies <1K followers as lt_1k', () => {
    expect(getFollowerBucket(0)).toBe('lt_1k');
    expect(getFollowerBucket(500)).toBe('lt_1k');
    expect(getFollowerBucket(999)).toBe('lt_1k');
  });

  it('classifies 1K~10K as 1k_10k', () => {
    expect(getFollowerBucket(1_000)).toBe('1k_10k');
    expect(getFollowerBucket(8_400)).toBe('1k_10k'); // H님 페르소나
    expect(getFollowerBucket(9_999)).toBe('1k_10k');
  });

  it('classifies 10K~100K as 10k_100k', () => {
    expect(getFollowerBucket(10_000)).toBe('10k_100k');
    expect(getFollowerBucket(50_000)).toBe('10k_100k');
    expect(getFollowerBucket(99_999)).toBe('10k_100k');
  });

  it('classifies >=100K as gte_100k', () => {
    expect(getFollowerBucket(100_000)).toBe('gte_100k');
    expect(getFollowerBucket(1_000_000)).toBe('gte_100k');
  });
});

describe('getPeerActivity — determinism', () => {
  it('returns identical output for identical input (no flicker)', () => {
    const trend = makeTrend({ id: 5, growth: 312, lifecycle: 'rising' });
    const a = getPeerActivity(trend, '1k_10k');
    const b = getPeerActivity(trend, '1k_10k');
    expect(a).toEqual(b);
  });

  it('differs across buckets for the same trend', () => {
    const trend = makeTrend({ id: 5, growth: 200 });
    const small = getPeerActivity(trend, 'lt_1k');
    const mid = getPeerActivity(trend, '1k_10k');
    expect(small).not.toEqual(mid);
  });

  it('differs across trends within the same bucket', () => {
    const a = getPeerActivity(makeTrend({ id: 1 }), '1k_10k');
    const b = getPeerActivity(makeTrend({ id: 2 }), '1k_10k');
    expect(a).not.toEqual(b);
  });
});

describe('getPeerActivity — value sanity', () => {
  it('always returns peerCount >= 3 (avoid demoralizing empty social proof)', () => {
    // Even a fading low-growth trend should show at least 3 peers, otherwise
    // the social proof signal is more discouraging than helpful.
    const lowEngagement = makeTrend({ id: 999, growth: 5, lifecycle: 'fading' });
    const result = getPeerActivity(lowEngagement, '1k_10k');
    expect(result.peerCount).toBeGreaterThanOrEqual(3);
  });

  it('rising trends attract more peers than fading trends (same growth)', () => {
    const rising = getPeerActivity(makeTrend({ id: 7, growth: 100, lifecycle: 'rising' }), '1k_10k');
    const fading = getPeerActivity(makeTrend({ id: 7, growth: 100, lifecycle: 'fading' }), '1k_10k');
    expect(rising.peerCount).toBeGreaterThan(fading.peerCount);
  });

  it('caps avgReachLift below the headline growth number', () => {
    // Peers don't all hit the top of the trend; median lift is much lower
    // than the headline +312% growth rate. Cap is 60%.
    const blockbuster = makeTrend({ id: 5, growth: 312 });
    const result = getPeerActivity(blockbuster, '1k_10k');
    expect(result.avgReachLift).toBeLessThanOrEqual(60 + 5); // +5 slack for jitter
    expect(result.avgReachLift).toBeLessThan(blockbuster.growth);
  });

  it('exposes a human-readable follower range label', () => {
    expect(getPeerActivity(makeTrend(), '1k_10k').followerRange).toBe('1K~10K');
    expect(getPeerActivity(makeTrend(), 'gte_100k').followerRange).toBe('100K+');
  });
});
