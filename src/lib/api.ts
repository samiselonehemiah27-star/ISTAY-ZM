import type {
  AiSearchResponse,
  BookingRecord,
  CurrencyCode,
  LivePulseSnapshot,
  Lodge,
  PaymentMethod,
  ReviewItem,
  TransferOption
} from '../types.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data as { message?: string; error?: string };
    throw new Error(err.message ?? err.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export function fetchCatalog(): Promise<{
  exchangeRateZmwToUsd: number;
  lodges: Lodge[];
  reviews: ReviewItem[];
}> {
  return requestJson('/api/lodges');
}

export function fetchLivePulse(): Promise<LivePulseSnapshot> {
  return requestJson('/api/live-pulse');
}

export function searchWithAi(query: string, currency: CurrencyCode): Promise<AiSearchResponse> {
  return requestJson('/api/search/ai', {
    method: 'POST',
    body: JSON.stringify({ query, currency })
  });
}

export function fetchBookings(): Promise<{ bookings: BookingRecord[] }> {
  return requestJson('/api/bookings');
}

export interface CreateBookingInput {
  lodgeId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  includeParkPermits: boolean;
  transferOption: TransferOption;
  currency: CurrencyCode;
  paymentMethod: PaymentMethod;
  guestFullName: string;
  guestEmail: string;
  guestPhone: string;
  identityDocumentType: 'ZAMBIAN_NRC' | 'PASSPORT';
  identityDocumentNumber: string;
}

export function createBooking(
  payload: CreateBookingInput,
  idempotencyKey: string
): Promise<{ booking: BookingRecord; remainingRooms: number }> {
  return requestJson('/api/bookings', {
    method: 'POST',
    headers: { 'x-idempotency-key': idempotencyKey },
    body: JSON.stringify(payload)
  });
}

export interface CreateReviewInput {
  lodgeId: string;
  authorName: string;
  originCity: string;
  rating: number;
  title: string;
  body: string;
  stayType: 'Couple' | 'Safari' | 'Business' | 'Family' | 'Solo';
}

export function createReview(
  payload: CreateReviewInput
): Promise<{ review: ReviewItem; lodge: Lodge }> {
  return requestJson('/api/reviews', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}
