import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { createHash } from 'node:crypto';

function stableNormalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableNormalize);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] !== undefined) {
        sorted[key] = stableNormalize(record[key]);
      }
    }
    return sorted;
  }
  return value;
}

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(private readonly prisma: PrismaService) {}

  buildKey(operation: string, input: unknown): string {
    const normalized = JSON.stringify(stableNormalize(input));
    return createHash('sha256')
      .update(`${operation}:${normalized}`)
      .digest('hex');
  }

  async get<T>(key: string): Promise<T | null> {
    const row = await this.prisma.aiCache.findUnique({ where: { key } });

    if (!row) {
      return null;
    }

    if (row.expiresAt.getTime() < Date.now()) {
      await this.prisma.aiCache
        .delete({ where: { key } })
        .catch(() => undefined);
      return null;
    }
    return row.response as T;
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const response = value as object;
    await this.prisma.aiCache.upsert({
      where: { key },
      update: { response, expiresAt },
      create: { key, response, expiresAt },
    });
  }

  async wrap<T>(
    key: string,
    ttlSeconds: number,
    producer: () => Promise<T>,
    shouldCache: (value: T) => boolean = () => true,
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached) {
      this.logger.debug(`AI cache hit: ${key.slice(0, 12)}`);
      return cached;
    }
    const value = await producer();
    if (shouldCache(value)) {
      await this.set(key, value, ttlSeconds);
    } else {
      this.logger.debug(`Skipping AI cache write for fallback: ${key.slice(0, 12)}`);
    }
    return value;
  }
}
