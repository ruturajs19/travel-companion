import { describe, expect, it } from 'vitest';
import { CacheService } from './cache.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('CacheService', () => {
  const service = new CacheService({} as PrismaService);

  it('builds identical keys regardless of nested object key order', () => {
    const a = service.buildKey('refineItineraryPart', {
      destination: 'Kyoto',
      dayNumber: 1,
      instruction: 'more cafes',
      currentActivities: [{ title: 'Temple', timeSlot: 'MORNING' }],
    });
    const b = service.buildKey('refineItineraryPart', {
      currentActivities: [{ timeSlot: 'MORNING', title: 'Temple' }],
      instruction: 'more cafes',
      dayNumber: 1,
      destination: 'Kyoto',
    });

    expect(a).toBe(b);
  });

  it('produces distinct keys when nested values differ', () => {
    const a = service.buildKey('refineItineraryPart', {
      destination: 'Kyoto',
      currentActivities: [{ title: 'Temple', timeSlot: 'MORNING' }],
    });
    const b = service.buildKey('refineItineraryPart', {
      destination: 'Kyoto',
      currentActivities: [{ title: 'Market', timeSlot: 'MORNING' }],
    });

    expect(a).not.toBe(b);
  });
});
