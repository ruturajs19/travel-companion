import {
  GeneratedDay,
  GeneratedItinerary,
  GroundedQARequest,
  GroundedAnswer,
  ItineraryRequest,
  RefineRequest,
} from '@travel-companion/contracts';

export interface AIProvider {
  generateItinerary(input: ItineraryRequest): Promise<GeneratedItinerary>;
  refineItineraryPart(input: RefineRequest): Promise<GeneratedDay>;
  answer(input: GroundedQARequest): Promise<GroundedAnswer>;
  generateAnswer(question: string, contextChunks: string[]): Promise<string>;
  embed(text: string[]): Promise<number[][]>;
}

export const AI_PROVIDER = Symbol('AI_PROVIDER');
export const AI_FALLBACK_SYMBOL = Symbol('AI_FALLBACK_SYMBOL');

export function markAsFallback<T extends object>(value: T): T {
  Object.defineProperty(value, AI_FALLBACK_SYMBOL, {
    value: true,
    enumerable: false,
  });
  return value;
}

export function isFallbackResult(value: unknown): boolean {
  return (
    value !== null &&
    typeof value === 'object' &&
    Boolean((value as Record<PropertyKey, unknown>)[AI_FALLBACK_SYMBOL])
  );
}
