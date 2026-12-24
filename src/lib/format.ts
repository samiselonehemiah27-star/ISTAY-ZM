import type { CurrencyCode, LodgeCategory, PaymentMethod, TransferOption } from '../types.ts';

export const ZMW_TO_USD = 0.037;

export function formatMoney(amountZmw: number, currency: CurrencyCode): string {
  if (currency === 'USD') {
    const usd = Math.round(amountZmw * ZMW_TO_USD);
    return `$${usd.toLocaleString('en-US')}`;
  }
  return `K${Math.round(amountZmw).toLocaleString('en-US')}`;
}

export const CATEGORY_LABELS: Record<LodgeCategory, string> = {
  SAFARI_LODGE: 'Safari Lodge',
  RIVER_RESORT: 'River & Lake Resort',
  BOUTIQUE_HOTEL: 'Boutique Hotel',
  ECO_CAMP: 'Solar Eco-Camp'
};

export const TRANSFER_OPTIONS_META: Record<
  TransferOption,
  { label: string; detail: string; costZmw: number }
> = {
  NONE: {
    label: 'Self-drive arrival',
    detail: 'Direct gated lodge parking with digital check-in',
    costZmw: 0
  },
  AIRPORT_4X4: {
    label: '4x4 airport pickup',
    detail: 'Private insured SUV meet-and-greet from nearest airport',
    costZmw: 1250
  },
  BOAT_TRANSFER: {
    label: 'River boat transfer',
    detail: 'Scheduled launch across the Zambezi or river channel',
    costZmw: 1850
  },
  CHARTER_FLIGHT: {
    label: 'Bush charter airstrip',
    detail: 'Light aircraft seat transfer to park dirt runway',
    costZmw: 9600
  }
};

export const PAYMENT_METHODS_META: Record<
  PaymentMethod,
  { label: string; detail: string }
> = {
  MTN_MOMO: {
    label: 'MTN MoMo Instant Push',
    detail: 'Authorize with USSD prompt on your Zambian line'
  },
  AIRTEL_MONEY: {
    label: 'Airtel Money Zambia',
    detail: 'Zero-card settlement with instant receipt reference'
  },
  ZAMTEL_MONEY: {
    label: 'Zamtel Kwacha',
    detail: 'Direct local mobile money escrow authorization'
  },
  CARD_TOKEN: {
    label: 'Visa or Mastercard (3DS Token)',
    detail: 'Single-use tokenized settlement, zero raw card storage'
  }
};

export function addDaysIso(offsetDays: number, baseDate?: string): string {
  const base = baseDate ? new Date(`${baseDate}T00:00:00`) : new Date();
  const next = new Date(base.getTime() + offsetDays * 86400000);
  return next.toISOString().slice(0, 10);
}

export function maskSensitiveValue(value: string): string {
  const clean = value.trim();
  if (clean.length <= 4) {
    return '••••';
  }
  return `${'•'.repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}

export function formatReadableDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}
