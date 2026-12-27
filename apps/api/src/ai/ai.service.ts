import { Inject, Injectable } from '@nestjs/common';
import {
  GeneratedDay,
  GeneratedItinerary,
  GroundedAnswer,
  GroundedQARequest,
  ItineraryRequest,
  RefineRequest,
} from '@travel-companion/contracts';
import {
  AI_PROVIDER,
  isFallbackResult,
  type AIProvider,
} from './ai.provider.js';
import { CacheService } from './cache.service.js';
import { RateLimitService } from './rate-limit.service.js';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration.js';

@Injectable()
export class AiService {
  constructor(
    @Inject(AI_PROVIDER) private readonly provider: AIProvider,
    private readonly cache: CacheService,
    private readonly rateLimit: RateLimitService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  private get ttl(): number {
    return this.config.get('ai', { infer: true }).cacheTtlSeconds;
  }

  generateItinerary(
    input: ItineraryRequest,
    userId?: string,
  ): Promise<GeneratedItinerary> {
    const key = this.cache.buildKey('generateItinerary', input);
    return this.cache.wrap(
      key,
      this.ttl,
      () => {
        this.rateLimit.consume(userId ?? 'global');
        return this.provider.generateItinerary(input);
      },
      (value) => !isFallbackResult(value),
    );
  }

  refineItineraryPart(
    input: RefineRequest,
    userId?: string,
  ): Promise<GeneratedDay> {
    const key = this.cache.buildKey('refineItineraryPart', input);
    return this.cache.wrap(
      key,
      this.ttl,
      () => {
        this.rateLimit.consume(userId ?? 'global');
        return this.provider.refineItineraryPart(input);
      },
      (value) => !isFallbackResult(value),
    );
  }

  answer(input: GroundedQARequest, userId?: string): Promise<GroundedAnswer> {
    this.rateLimit.consume(userId ?? 'global');
    return this.provider.answer(input);
  }

  generateAnswer(
    question: string,
    contextChunks: string[],
    userId?: string,
  ): Promise<string> {
    this.rateLimit.consume(userId ?? 'global');
    return this.provider.generateAnswer(question, contextChunks);
  }

  embed(texts: string[], userId?: string): Promise<number[][]> {
    this.rateLimit.consume(userId ?? 'global');
    return this.provider.embed(texts);
  }
}
