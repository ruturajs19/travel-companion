import { Injectable, Logger } from '@nestjs/common';
import { AIQuotaExceededError } from './ai.errors.js';

export interface RateLimitConfig {
  perMinute: number;
  perDay: number;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);
  private readonly hitsByKey = new Map<string, number[]>();

  constructor(private readonly config: RateLimitConfig) {}

  private prune(key: string, now: number): number[] {
    const existing = this.hitsByKey.get(key);
    if (!existing) return [];
    const cutoff = now - DAY_MS;
    const recent = existing.filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      this.hitsByKey.delete(key);
    } else if (recent.length !== existing.length) {
      this.hitsByKey.set(key, recent);
    }
    return recent;
  }

  consume(key = 'global', now: number = Date.now()): void {
    const bucketKey = key.trim() || 'global';
    const dayHits = this.prune(bucketKey, now);
    const minuteCutoff = now - MINUTE_MS;
    const minuteCount = dayHits.filter((ts) => ts > minuteCutoff).length;

    if (minuteCount >= this.config.perMinute) {
      this.logger.warn(`AI per-minute rate limit reached for ${bucketKey}`);
      throw new AIQuotaExceededError(
        'AI request limit reached. Please try again in a minute',
      );
    }
    if (dayHits.length >= this.config.perDay) {
      this.logger.warn(`AI per-day rate limit reached for ${bucketKey}`);
      throw new AIQuotaExceededError(
        'AI request limit reached. Please try again tomorrow',
      );
    }

    dayHits.push(now);
    this.hitsByKey.set(bucketKey, dayHits);

    // Opportunistic cleanup to keep map bounded
    if (this.hitsByKey.size > 10_000) {
      for (const k of this.hitsByKey.keys()) {
        this.prune(k, now);
      }
    }
  }

  snapshot(
    key = 'global',
    now: number = Date.now(),
  ): { minute: number; day: number } {
    const dayHits = this.prune(key, now);
    const minuteCutoff = now - MINUTE_MS;
    return {
      minute: dayHits.filter((ts) => ts > minuteCutoff).length,
      day: dayHits.length,
    };
  }
}
