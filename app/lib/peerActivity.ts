import type { Trend } from './types';

/**
 * Peer activity data for a trend, scoped to creators with similar follower count.
 *
 * Rationale: User interview (HW8-1) revealed that absolute growth rates ("+312%")
 * trigger source-validation skepticism, while relative peer comparisons
 * ("47 similar creators tried this") create immediate, action-oriented trust.
 * The asymmetry is cognitive: relative values pre-cancel the noise that absolute
 * values force the user to mentally compute. We surface peer activity directly
 * on every trend card to convert latent trust into save-rate.
 */
export interface PeerActivity {
  /** number of similar-follower-range creators who tried this trend in last 7 days */
  peerCount: number;
  /** average reach lift achieved by those peers vs their own baseline */
  avgReachLift: number;
  /** human-readable follower range label, e.g. "1K~10K" */
  followerRange: string;
}

export type FollowerBucket = 'lt_1k' | '1k_10k' | '10k_100k' | 'gte_100k';

const BUCKET_LABEL: Record<FollowerBucket, string> = {
  lt_1k: '~1K',
  '1k_10k': '1K~10K',
  '10k_100k': '10K~100K',
  gte_100k: '100K+',
};

export function getFollowerBucket(followers: number): FollowerBucket {
  if (followers < 1_000) return 'lt_1k';
  if (followers < 10_000) return '1k_10k';
  if (followers < 100_000) return '10k_100k';
  return 'gte_100k';
}

/**
 * Compute peer activity for a trend within a follower bucket.
 *
 * Currently uses a deterministic seeded function for demo/MVP. In production
 * this would query an aggregation service (e.g. BigQuery on platform snapshots).
 * The shape and contract are stable, so the UI doesn't need to change when we
 * swap the backend.
 */
export function getPeerActivity(
  trend: Pick<Trend, 'id' | 'growth' | 'lifecycle'>,
  bucket: FollowerBucket
): PeerActivity {
  // Seeded deterministic generation — same trend+bucket always yields same numbers.
  // This matters for the demo (no flicker on re-render) and for any future caching.
  const seed = trend.id * 7 + bucketSeed(bucket);

  // Peer count scales with trend growth, with bucket modulation.
  // Rising trends draw more peers; fading trends draw fewer (cool-off effect).
  const lifecycleMultiplier = trend.lifecycle === 'rising' ? 1.0
    : trend.lifecycle === 'peak' ? 0.7
    : 0.35;

  const basePeerCount = Math.round((trend.growth || 50) / 4 * lifecycleMultiplier);
  const peerCount = Math.max(3, basePeerCount + (seed % 23));

  // Reach lift correlates with growth but caps below the headline number
  // — peers don't all hit the top of the trend; the median is much lower.
  const avgReachLift = Math.round(
    Math.min(trend.growth * 0.35, 60) + ((seed % 11) - 5)
  );

  return {
    peerCount,
    avgReachLift,
    followerRange: BUCKET_LABEL[bucket],
  };
}

function bucketSeed(bucket: FollowerBucket): number {
  return { lt_1k: 13, '1k_10k': 29, '10k_100k': 47, gte_100k: 61 }[bucket];
}
