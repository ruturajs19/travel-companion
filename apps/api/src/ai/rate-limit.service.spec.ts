import { describe, expect, it } from 'vitest';
import { AIQuotaExceededError } from './ai.errors.js';
import { RateLimitService } from './rate-limit.service.js';

describe('RateLimitService', () => {
  it('enforces per-user sliding minute windows accurately (60s, no off-by-one)', () => {
    const limiter = new RateLimitService({ perMinute: 2, perDay: 10 });
    const t0 = 1_000_000;

    expect(() => limiter.consume('user-a', t0)).not.toThrow();
    expect(() => limiter.consume('user-a', t0 + 10_000)).not.toThrow();
    expect(() => limiter.consume('user-a', t0 + 20_000)).toThrow(
      AIQuotaExceededError,
    );

    // Separate user has an independent bucket
    expect(() => limiter.consume('user-b', t0 + 20_000)).not.toThrow();
    expect(limiter.snapshot('user-b', t0 + 20_000)).toEqual({
      minute: 1,
      day: 1,
    });

    // After 60_001ms the first hit rolls off the minute window
    expect(() => limiter.consume('user-a', t0 + 60_001)).not.toThrow();
  });

  it('enforces per-user daily limits', () => {
    const limiter = new RateLimitService({ perMinute: 10, perDay: 2 });
    const t0 = 1_000_000;

    limiter.consume('user-c', t0);
    limiter.consume('user-c', t0 + 120_000);
    expect(() => limiter.consume('user-c', t0 + 240_000)).toThrow(
      AIQuotaExceededError,
    );
  });
});
