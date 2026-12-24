import type {
  AdminOverviewResponse,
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

export function fetchAdminStatus(): Promise<{
  mode: 'env' | 'claimed' | 'bootstrap';
  requiresTwoFactor: boolean;
  configuredEmailHint: string | null;
}> {
  return requestJson('/api/admin/status');
}

export interface AdminAuthResult {
  token?: string;
  expiresAt?: string;
  idleTimeoutMinutes?: number;
  email?: string;
  twoFactorEnabled?: boolean;
  requiresTwoFactor?: boolean;
}

export function bootstrapAdmin(email: string, password: string): Promise<AdminAuthResult> {
  return requestJson('/api/admin/bootstrap', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

export function loginAdmin(
  email: string,
  password: string,
  totpCode?: string
): Promise<AdminAuthResult> {
  return requestJson('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, totpCode: totpCode || undefined })
  });
}

export function logoutAdmin(token: string): Promise<{ signedOut: boolean }> {
  return requestJson('/api/admin/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
}

export function revokeAllAdminSessions(token: string): Promise<{ revokedCount: number }> {
  return requestJson('/api/admin/sessions/revoke-all', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
}

export function fetchAdminOverview(token: string): Promise<AdminOverviewResponse> {
  return requestJson('/api/admin/overview', {
    headers: { Authorization: `Bearer ${token}` }
  });
}

export function updateAdminLodge(
  token: string,
  lodgeId: string,
  payload: { roomsAvailable: number; pricePerNightZmw: number }
): Promise<{ lodge: Lodge }> {
  return requestJson(`/api/admin/lodges/${encodeURIComponent(lodgeId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload)
  });
}

export function updateAdminBookingStatus(
  token: string,
  bookingId: string,
  status: 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED'
): Promise<{ booking: BookingRecord }> {
  return requestJson(`/api/admin/bookings/${encodeURIComponent(bookingId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status })
  });
}

export function deleteAdminReview(
  token: string,
  reviewId: string
): Promise<{ removedId: string }> {
  return requestJson(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
}

export function setupAdminTwoFactor(
  token: string
): Promise<{ secret: string; otpauthUrl: string }> {
  return requestJson('/api/admin/2fa/setup', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
}

export function verifyAdminTwoFactor(
  token: string,
  code: string
): Promise<{ enabled: boolean; recoveryCodes: string[] }> {
  return requestJson('/api/admin/2fa/verify', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ code })
  });
}

export function disableAdminTwoFactor(
  token: string,
  password: string,
  code: string
): Promise<{ enabled: boolean }> {
  return requestJson('/api/admin/2fa/disable', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ password, code })
  });
}
