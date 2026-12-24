export type CurrencyCode = 'ZMW' | 'USD';

export type LodgeCategory = 'SAFARI_LODGE' | 'BOUTIQUE_HOTEL' | 'RIVER_RESORT' | 'ECO_CAMP';

export type TransferOption = 'NONE' | 'AIRPORT_4X4' | 'BOAT_TRANSFER' | 'CHARTER_FLIGHT';

export type PaymentMethod = 'MTN_MOMO' | 'AIRTEL_MONEY' | 'ZAMTEL_MONEY' | 'CARD_TOKEN';

export type AppView = 'explore' | 'search' | 'trips' | 'vault' | 'admin';

export interface AdminAuditEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  ip: string;
  outcome: 'SUCCESS' | 'BLOCKED' | 'FAILED' | 'UPDATED';
  detail: string;
}

export interface AdminOverviewResponse {
  session: {
    email: string;
    expiresAt: string;
    activeSessions: number;
    mode: 'env' | 'claimed' | 'bootstrap';
    twoFactorEnabled: boolean;
    remainingRecoveryCodes: number;
  };
  metrics: {
    totalBookings: number;
    confirmedBookings: number;
    checkedInBookings: number;
    totalRevenueZmw: number;
    totalOpenSuites: number;
    totalReviews: number;
  };
  lodges: Lodge[];
  bookings: BookingRecord[];
  reviews: ReviewItem[];
  auditLog: AdminAuditEntry[];
}

export interface ReviewItem {
  id: string;
  lodgeId: string;
  authorName: string;
  originCity: string;
  rating: number;
  title: string;
  body: string;
  stayType: string;
  createdAt: string;
}

export interface Lodge {
  id: string;
  name: string;
  province: string;
  destination: string;
  category: LodgeCategory;
  rating: number;
  reviewCount: number;
  travelersChoice: boolean;
  ecoCertified: boolean;
  pricePerNightZmw: number;
  parkFeePerGuestPerDayZmw: number;
  roomsAvailable: number;
  activeViewers: number;
  hasStarlink: boolean;
  starlinkMbps: number;
  hasSolarBackup: boolean;
  instantConfirm: boolean;
  bestSeason: string;
  coordinates: { lat: number; lng: number };
  imageUrl: string | null;
  visualTheme: 'zambezi' | 'luangwa' | 'lusaka' | 'lower-zambezi' | 'kafue' | 'kariba';
  highlights: string[];
  transferOptions: TransferOption[];
  description: string;
  checkInTime: string;
  checkOutTime: string;
}

export interface LivePulseSnapshot {
  serverTime: string;
  activeTravelersOnline: number;
  recentEvent: {
    id: string;
    message: string;
    lodgeId: string;
    secondsAgo: number;
  };
  inventorySnapshot: Array<{
    id: string;
    roomsAvailable: number;
    activeViewers: number;
  }>;
}

export interface BookingRecord {
  id: string;
  bookingReference: string;
  lodgeId: string;
  lodgeName: string;
  destination: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  rooms: number;
  transferOption: TransferOption;
  includeParkPermits: boolean;
  accommodationZmw: number;
  parkFeesZmw: number;
  transferZmw: number;
  serviceFeeZmw: number;
  totalZmw: number;
  currency: CurrencyCode;
  paymentMethod: PaymentMethod;
  paymentToken: string;
  status: string;
  qrCheckInCode: string;
  guestDisplayName: string;
  maskedPhone: string;
  maskedDocument: string;
  createdAt: string;
}

export interface VaultIdentityProfile {
  fullName: string;
  email: string;
  phone: string;
  documentType: 'ZAMBIAN_NRC' | 'PASSPORT';
  documentNumber: string;
  preferredCurrency: CurrencyCode;
}

export interface AiSearchResponse {
  queryAccepted: boolean;
  redactionsApplied: number;
  conciergeSummary: string;
  appliedSignals: string[];
  results: Lodge[];
}
