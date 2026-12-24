import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import type { CurrencyCode, LodgeRecord } from './data.ts';
import { runAiInputGuardrails, validateAiOutputIds } from './security.ts';

const aiIntentSchema = z.object({
  matchedIds: z.array(z.string()).max(10),
  appliedSignals: z.array(z.string().max(48)).max(6),
  conciergeSummary: z.string().max(260)
});

export interface AiSearchResult {
  queryAccepted: boolean;
  blockReason?: string;
  redactionsApplied: number;
  conciergeSummary: string;
  appliedSignals: string[];
  results: LodgeRecord[];
  error?: string;
  statusCode?: number;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
});

export async function runGroundedAiSearch(
  rawQuery: string,
  currency: CurrencyCode,
  inventory: LodgeRecord[]
): Promise<AiSearchResult> {
  const guard = runAiInputGuardrails(rawQuery);
  if (!guard.allowed) {
    return {
      queryAccepted: false,
      blockReason: guard.blockReason,
      redactionsApplied: 0,
      conciergeSummary: 'Your query could not be processed due to security policy.',
      appliedSignals: ['Guardrail blocked'],
      results: [],
      statusCode: 422
    };
  }

  if (!process.env.GEMINI_API_KEY) {
    return {
      queryAccepted: true,
      redactionsApplied: guard.redactionsApplied,
      conciergeSummary: 'AI concierge service is not configured yet.',
      appliedSignals: [],
      results: [],
      error: 'GEMINI_API_KEY is missing on the server. Configure it in Settings > Secrets.',
      statusCode: 503
    };
  }

  const catalog = inventory.map((lodge) => ({
    id: lodge.id,
    name: lodge.name,
    province: lodge.province,
    destination: lodge.destination,
    category: lodge.category,
    rating: lodge.rating,
    pricePerNightZmw: lodge.pricePerNightZmw,
    parkFeePerGuestPerDayZmw: lodge.parkFeePerGuestPerDayZmw,
    hasStarlink: lodge.hasStarlink,
    starlinkMbps: lodge.starlinkMbps,
    hasSolarBackup: lodge.hasSolarBackup,
    bestSeason: lodge.bestSeason,
    transferOptions: lodge.transferOptions,
    highlights: lodge.highlights,
    description: lodge.description
  }));

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are the grounded hospitality search router for ISTAY ZM, a verified hotel and safari lodge booking platform in Zambia. Analyze the traveler request strictly against the supplied JSON inventory. Exchange rate: 1 ZMW = 0.037 USD. Never invent property IDs, prices, or amenities. Return strict JSON matching the requested schema. In appliedSignals, list 2 to 5 concise plain-language criteria extracted (for example: "Livingstone & Zambezi", "Under K15,000", "Starlink verified", "Solar backup"). In conciergeSummary, write 1 to 2 clear, helpful sentences explaining why the returned stays fit.',
    input: JSON.stringify({
      query: guard.sanitizedText,
      displayCurrency: currency,
      verifiedInventory: catalog
    }),
    store: false,
    generation_config: {
      thinking_level: 'low'
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          matchedIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Ordered array of verified lodge IDs matching the user request.'
          },
          appliedSignals: {
            type: 'array',
            items: { type: 'string' },
            description: 'Short extracted search criteria.'
          },
          conciergeSummary: {
            type: 'string',
            description: 'Concise 1-2 sentence explanation grounded strictly in the inventory.'
          }
        },
        required: ['matchedIds', 'appliedSignals', 'conciergeSummary']
      }
    }
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('AI search returned an empty response.');
  }

  const parsed = aiIntentSchema.safeParse(JSON.parse(rawText));
  if (!parsed.success) {
    throw new Error('AI search response failed schema validation.');
  }

  const verifiedIds = new Set(inventory.map((item) => item.id));
  const safeIds = validateAiOutputIds(parsed.data.matchedIds, verifiedIds);
  const matchedLodges = safeIds
    .map((id) => inventory.find((item) => item.id === id))
    .filter((item): item is LodgeRecord => Boolean(item));

  return {
    queryAccepted: true,
    redactionsApplied: guard.redactionsApplied,
    conciergeSummary: parsed.data.conciergeSummary,
    appliedSignals: parsed.data.appliedSignals,
    results: matchedLodges
  };
}
