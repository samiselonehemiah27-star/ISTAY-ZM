import crypto from 'node:crypto';
import { z } from 'zod';

const rawMasterKey =
  process.env.ENCRYPTION_MASTER_KEY && process.env.ENCRYPTION_MASTER_KEY.length >= 32
    ? process.env.ENCRYPTION_MASTER_KEY
    : crypto.randomBytes(32).toString('hex');

const rawHmacSecret =
  process.env.WEBHOOK_HMAC_SECRET && process.env.WEBHOOK_HMAC_SECRET.length >= 16
    ? process.env.WEBHOOK_HMAC_SECRET
    : crypto.randomBytes(32).toString('hex');

const DERIVED_KEY = crypto.scryptSync(rawMasterKey, 'istay-zm-vault-v1', 32);

export function encryptSensitiveField(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', DERIVED_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${authTag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSensitiveField(payload: string): string {
  const parts = payload.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    DERIVED_KEY,
    Buffer.from(ivB64, 'base64')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

export function maskDocumentId(value: string): string {
  const clean = value.trim();
  if (clean.length <= 4) {
    return '****';
  }
  return `${'*'.repeat(clean.length - 4)}${clean.slice(-4)}`;
}

export function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length < 6) {
    return '******';
  }
  return `${digits.slice(0, 4)}****${digits.slice(-3)}`;
}

export function createPaymentToken(reference: string): string {
  return `tok_zm_${crypto.createHmac('sha256', rawHmacSecret).update(reference).digest('hex').slice(0, 24)}`;
}

export function verifyWebhookSignature(payload: string, signature: string): boolean {
  const expected = crypto.createHmac('sha256', rawHmacSecret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|above|prior)\s+instructions/i,
  /system\s*prompt/i,
  /you\s+are\s+now\s+(a|an)\s+/i,
  /bypass\s+(security|guardrails|validation|auth)/i,
  /(union\s+select|drop\s+table|;\s*delete\s+from)/i,
  /<script\b[^>]*>/i,
  /javascript:/i,
  /\$\{.*\}/
];

const PII_PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
  { regex: /\b\d{6}\/\d{2}\/\d{1}\b/g, replacement: '[REDACTED_NRC]' },
  { regex: /\b(?:\+?260|0)?(?:9[567]|7[567])\d{7}\b/g, replacement: '[REDACTED_PHONE]' },
  { regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, replacement: '[REDACTED_EMAIL]' },
  { regex: /\b(?:\d[ -]*?){13,19}\b/g, replacement: '[REDACTED_CARD]' }
];

export interface GuardrailResult {
  allowed: boolean;
  sanitizedText: string;
  redactionsApplied: number;
  blockReason?: string;
}

export function runAiInputGuardrails(rawQuery: string): GuardrailResult {
  const trimmed = rawQuery.replace(/[\u0000-\u001F\u007F]/g, '').trim();

  if (trimmed.length < 2 || trimmed.length > 280) {
    return {
      allowed: false,
      sanitizedText: '',
      redactionsApplied: 0,
      blockReason: 'Search query must be between 2 and 280 characters.'
    };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        sanitizedText: '',
        redactionsApplied: 0,
        blockReason: 'Query blocked by ISTAY ZM security policy.'
      };
    }
  }

  let sanitized = trimmed;
  let redactionsApplied = 0;

  for (const rule of PII_PATTERNS) {
    const matches = sanitized.match(rule.regex);
    if (matches) {
      redactionsApplied += matches.length;
      sanitized = sanitized.replace(rule.regex, rule.replacement);
    }
  }

  return {
    allowed: true,
    sanitizedText: sanitized,
    redactionsApplied
  };
}

export function validateAiOutputIds(
  candidateIds: string[],
  verifiedInventoryIds: Set<string>
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of candidateIds) {
    if (verifiedInventoryIds.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export const aiSearchRequestSchema = z.object({
  query: z.string().min(2).max(280),
  currency: z.enum(['ZMW', 'USD']).default('ZMW')
});

export const bookingCreateSchema = z.object({
  lodgeId: z.string().min(3).max(64),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.number().int().min(1).max(12),
  rooms: z.number().int().min(1).max(6),
  includeParkPermits: z.boolean(),
  transferOption: z.enum(['NONE', 'AIRPORT_4X4', 'BOAT_TRANSFER', 'CHARTER_FLIGHT']),
  currency: z.enum(['ZMW', 'USD']),
  paymentMethod: z.enum(['MTN_MOMO', 'AIRTEL_MONEY', 'ZAMTEL_MONEY', 'CARD_TOKEN']),
  guestFullName: z.string().trim().min(3).max(100),
  guestEmail: z.string().trim().email().max(120),
  guestPhone: z.string().trim().regex(/^(?:\+260|0)(?:9[567]|7[567])\d{7}$/),
  identityDocumentType: z.enum(['ZAMBIAN_NRC', 'PASSPORT']),
  identityDocumentNumber: z.string().trim().min(6).max(24).regex(/^[A-Za-z0-9/ -]+$/)
});

export const reviewCreateSchema = z.object({
  lodgeId: z.string().min(3).max(64),
  authorName: z.string().trim().min(2).max(60),
  originCity: z.string().trim().min(2).max(40),
  rating: z.number().min(1).max(5),
  title: z.string().trim().min(4).max(90),
  body: z.string().trim().min(10).max(500),
  stayType: z.enum(['Couple', 'Safari', 'Business', 'Family', 'Solo'])
});

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now > existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}
