import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import {
  INITIAL_LODGES,
  INITIAL_REVIEWS,
  LIVE_TICKER_CITIES,
  TRANSFER_COSTS_ZMW,
  ZMW_TO_USD_RATE
} from './server/data.ts';
import type { CurrencyCode, LodgeRecord, ReviewItem } from './server/data.ts';
import { runGroundedAiSearch } from './server/aiSearch.ts';
import {
  aiSearchRequestSchema,
  bookingCreateSchema,
  checkRateLimit,
  createPaymentToken,
  encryptSensitiveField,
  maskDocumentId,
  maskPhoneNumber,
  reviewCreateSchema,
  verifyWebhookSignature
} from './server/security.ts';
import {
  adminBookingStatusSchema,
  adminBootstrapSchema,
  adminLodgeUpdateSchema,
  adminLoginSchema,
  adminTwoFactorDisableSchema,
  adminTwoFactorVerifySchema,
  beginTwoFactorSetup,
  checkLockout,
  claimBootstrapAdmin,
  clearFailedAttempts,
  confirmTwoFactorSetup,
  createAdminSession,
  disableTwoFactor,
  getActiveAdminEmail,
  getActiveSessionCount,
  getAdminMode,
  getAuditLog,
  getRemainingRecoveryCodes,
  isTwoFactorEnabled,
  recordAdminAudit,
  registerFailedAttempt,
  requireAdminAuth,
  revokeAllAdminSessions,
  revokeAdminSession,
  verifyAdminPassword,
  verifySecondFactor,
  waitFailureDelay
} from './server/adminAuth.ts';
import type { AuthenticatedAdminRequest } from './server/adminAuth.ts';

interface StoredBooking {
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
  transferOption: string;
  includeParkPermits: boolean;
  accommodationZmw: number;
  parkFeesZmw: number;
  transferZmw: number;
  serviceFeeZmw: number;
  totalZmw: number;
  currency: CurrencyCode;
  paymentMethod: string;
  paymentToken: string;
  status: 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED';
  qrCheckInCode: string;
  guestDisplayName: string;
  maskedPhone: string;
  maskedDocument: string;
  encryptedDocumentCiphertext: string;
  createdAt: string;
}

const lodges: LodgeRecord[] = INITIAL_LODGES.map((l) => ({ ...l }));
const reviews: ReviewItem[] = INITIAL_REVIEWS.map((r) => ({ ...r }));
const bookingStore = new Map<string, StoredBooking>();
const idempotencyCache = new Map<string, StoredBooking>();

function sanitizeBooking(record: StoredBooking) {
  return {
    id: record.id,
    bookingReference: record.bookingReference,
    lodgeId: record.lodgeId,
    lodgeName: record.lodgeName,
    destination: record.destination,
    checkIn: record.checkIn,
    checkOut: record.checkOut,
    nights: record.nights,
    guests: record.guests,
    rooms: record.rooms,
    transferOption: record.transferOption,
    includeParkPermits: record.includeParkPermits,
    accommodationZmw: record.accommodationZmw,
    parkFeesZmw: record.parkFeesZmw,
    transferZmw: record.transferZmw,
    serviceFeeZmw: record.serviceFeeZmw,
    totalZmw: record.totalZmw,
    currency: record.currency,
    paymentMethod: record.paymentMethod,
    paymentToken: record.paymentToken,
    status: record.status,
    qrCheckInCode: record.qrCheckInCode,
    guestDisplayName: record.guestDisplayName,
    maskedPhone: record.maskedPhone,
    maskedDocument: record.maskedDocument,
    createdAt: record.createdAt
  };
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false
    })
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'istay-zm' });
  });

  app.get('/api/lodges', (_req, res) => {
    res.json({
      exchangeRateZmwToUsd: ZMW_TO_USD_RATE,
      lodges,
      reviews
    });
  });

  app.get('/api/live-pulse', (_req, res) => {
    const sampleLodge = lodges[Math.floor(Math.random() * lodges.length)];
    const city = LIVE_TICKER_CITIES[Math.floor(Math.random() * LIVE_TICKER_CITIES.length)];
    res.json({
      serverTime: new Date().toISOString(),
      activeTravelersOnline: 184 + Math.floor(Math.random() * 68),
      recentEvent: {
        id: crypto.randomUUID(),
        message: `Traveler in ${city} booked ${sampleLodge.name}`,
        lodgeId: sampleLodge.id,
        secondsAgo: 14 + Math.floor(Math.random() * 44)
      },
      inventorySnapshot: lodges.map((l) => ({
        id: l.id,
        roomsAvailable: l.roomsAvailable,
        activeViewers: Math.max(3, l.activeViewers + Math.floor(Math.random() * 5) - 2)
      }))
    });
  });

  app.post('/api/search/ai', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`ai:${ip}`, 25, 60000)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many AI searches. Please wait a moment and try again.'
      });
      return;
    }

    const parsed = aiSearchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_SEARCH_PAYLOAD',
        message: 'Please enter a valid search prompt between 2 and 280 characters.'
      });
      return;
    }

    try {
      const result = await runGroundedAiSearch(parsed.data.query, parsed.data.currency, lodges);
      if (!result.queryAccepted) {
        res.status(result.statusCode ?? 422).json({
          error: 'GUARDRAIL_BLOCKED',
          message: result.blockReason ?? 'Query blocked by security policy.'
        });
        return;
      }
      if (result.error) {
        res.status(result.statusCode ?? 502).json({
          error: 'AI_SERVICE_ERROR',
          message: result.error
        });
        return;
      }
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to complete AI search.';
      res.status(502).json({
        error: 'AI_SEARCH_FAILED',
        message
      });
    }
  });

  app.get('/api/bookings', (_req, res) => {
    const items = Array.from(bookingStore.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(sanitizeBooking);
    res.json({ bookings: items });
  });

  app.post('/api/bookings', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`book:${ip}`, 15, 60000)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many reservation attempts. Please wait a minute.'
      });
      return;
    }

    const idempotencyHeader = req.headers['x-idempotency-key'];
    if (typeof idempotencyHeader === 'string' && idempotencyCache.has(idempotencyHeader)) {
      res.status(200).json({ booking: sanitizeBooking(idempotencyCache.get(idempotencyHeader)!) });
      return;
    }

    const parsed = bookingCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_FAILED',
        message: 'Please check your guest name, email, Zambian phone (+260...), and NRC/Passport format.'
      });
      return;
    }

    const data = parsed.data;
    const lodge = lodges.find((item) => item.id === data.lodgeId);
    if (!lodge) {
      res.status(404).json({ error: 'LODGE_NOT_FOUND', message: 'Selected property was not found.' });
      return;
    }
    if (lodge.roomsAvailable < data.rooms) {
      res.status(409).json({
        error: 'INSUFFICIENT_INVENTORY',
        message: `Only ${lodge.roomsAvailable} suite(s) currently remain at ${lodge.name}.`
      });
      return;
    }

    const start = new Date(data.checkIn);
    const end = new Date(data.checkOut);
    const nights = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    if (!Number.isFinite(nights) || nights < 1 || nights > 30) {
      res.status(400).json({ error: 'INVALID_STAY_DATES', message: 'Stay duration must be 1 to 30 nights.' });
      return;
    }

    const accommodationZmw = lodge.pricePerNightZmw * nights * data.rooms;
    const parkFeesZmw =
      data.includeParkPermits && lodge.parkFeePerGuestPerDayZmw > 0
        ? lodge.parkFeePerGuestPerDayZmw * data.guests * nights
        : 0;
    const transferZmw = TRANSFER_COSTS_ZMW[data.transferOption] ?? 0;
    const serviceFeeZmw = Math.round(accommodationZmw * 0.04);
    const totalZmw = accommodationZmw + parkFeesZmw + transferZmw + serviceFeeZmw;

    lodge.roomsAvailable = Math.max(0, lodge.roomsAvailable - data.rooms);

    const bookingId = crypto.randomUUID();
    const bookingReference = `ZM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const encryptedDocumentCiphertext = encryptSensitiveField(data.identityDocumentNumber);
    const paymentToken = createPaymentToken(`${bookingId}:${totalZmw}`);
    const qrDigest = crypto.createHash('sha256').update(`${bookingId}:${bookingReference}`).digest('hex').slice(0, 12).toUpperCase();

    const record: StoredBooking = {
      id: bookingId,
      bookingReference,
      lodgeId: lodge.id,
      lodgeName: lodge.name,
      destination: lodge.destination,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      nights,
      guests: data.guests,
      rooms: data.rooms,
      transferOption: data.transferOption,
      includeParkPermits: data.includeParkPermits && lodge.parkFeePerGuestPerDayZmw > 0,
      accommodationZmw,
      parkFeesZmw,
      transferZmw,
      serviceFeeZmw,
      totalZmw,
      currency: data.currency,
      paymentMethod: data.paymentMethod,
      paymentToken,
      status: 'CONFIRMED',
      qrCheckInCode: `ISTAYZM:${bookingReference}:${qrDigest}`,
      guestDisplayName: data.guestFullName,
      maskedPhone: maskPhoneNumber(data.guestPhone),
      maskedDocument: maskDocumentId(data.identityDocumentNumber),
      encryptedDocumentCiphertext,
      createdAt: new Date().toISOString()
    };

    bookingStore.set(record.id, record);
    if (typeof idempotencyHeader === 'string' && idempotencyHeader.length >= 8) {
      idempotencyCache.set(idempotencyHeader, record);
    }

    res.status(201).json({
      booking: sanitizeBooking(record),
      remainingRooms: lodge.roomsAvailable
    });
  });

  app.post('/api/reviews', (req, res) => {
    const parsed = reviewCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_REVIEW',
        message: 'Please provide your name, city, rating, headline, and review text.'
      });
      return;
    }

    const lodge = lodges.find((item) => item.id === parsed.data.lodgeId);
    if (!lodge) {
      res.status(404).json({ error: 'LODGE_NOT_FOUND', message: 'Property not found.' });
      return;
    }

    const newReview: ReviewItem = {
      id: crypto.randomUUID(),
      lodgeId: lodge.id,
      authorName: parsed.data.authorName,
      originCity: parsed.data.originCity,
      rating: parsed.data.rating,
      title: parsed.data.title,
      body: parsed.data.body,
      stayType: parsed.data.stayType,
      createdAt: new Date().toISOString().slice(0, 10)
    };

    reviews.unshift(newReview);
    const totalScore = lodge.rating * lodge.reviewCount + newReview.rating;
    lodge.reviewCount += 1;
    lodge.rating = Math.round((totalScore / lodge.reviewCount) * 100) / 100;

    res.status(201).json({ review: newReview, lodge });
  });

  app.post('/api/payments/webhook', (req, res) => {
    const signature = req.headers['x-istay-signature'];
    if (typeof signature !== 'string' || !verifyWebhookSignature(JSON.stringify(req.body ?? {}), signature)) {
      res.status(401).json({ error: 'INVALID_WEBHOOK_SIGNATURE' });
      return;
    }
    res.json({ received: true });
  });

  app.get('/api/admin/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      mode: getAdminMode(),
      requiresTwoFactor: isTwoFactorEnabled(),
      configuredEmailHint: getAdminMode() === 'env' ? getActiveAdminEmail() : null
    });
  });

  app.post('/api/admin/bootstrap', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = getClientIp(req);
    if (!checkRateLimit(`admin-boot:${ip}`, 5, 60000)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many setup attempts. Please wait a minute.'
      });
      return;
    }
    if (getAdminMode() !== 'bootstrap') {
      res.status(409).json({
        error: 'ALREADY_CONFIGURED',
        message: 'An administrator account is already active.'
      });
      return;
    }

    const parsed = adminBootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid administrator credentials.';
      res.status(400).json({ error: 'VALIDATION_FAILED', message: firstIssue });
      return;
    }

    try {
      const claimedEmail = await claimBootstrapAdmin(parsed.data.email, parsed.data.password, ip);
      const session = createAdminSession(claimedEmail, ip, req.headers['user-agent'] ?? '');
      res.status(201).json({
        token: session.token,
        expiresAt: session.expiresAt,
        idleTimeoutMinutes: session.idleTimeoutMinutes,
        email: claimedEmail,
        twoFactorEnabled: isTwoFactorEnabled()
      });
    } catch (err) {
      res.status(409).json({
        error: 'BOOTSTRAP_LOCKED',
        message: err instanceof Error ? err.message : 'Unable to claim admin account.'
      });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = getClientIp(req);
    const lockout = checkLockout(ip);
    if (lockout.locked) {
      res.setHeader('Retry-After', String(lockout.retryAfterSec));
      recordAdminAudit('ADMIN_LOGIN', 'unknown', ip, 'BLOCKED', `Locked out (${lockout.retryAfterSec}s remaining)`);
      res.status(429).json({
        error: 'ACCOUNT_LOCKED',
        retryAfterSec: lockout.retryAfterSec,
        message: `Too many failed attempts. Sign-in locked for ${Math.ceil(lockout.retryAfterSec / 60)} minute(s).`
      });
      return;
    }

    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_LOGIN_INPUT',
        message: 'Enter a valid email address and password.'
      });
      return;
    }

    const { email, password, totpCode } = parsed.data;
    const passwordOk = await verifyAdminPassword(email, password);
    if (!passwordOk) {
      await waitFailureDelay();
      const attempt = registerFailedAttempt(ip);
      recordAdminAudit(
        'ADMIN_LOGIN',
        email.toLowerCase(),
        ip,
        attempt.lockedOut ? 'BLOCKED' : 'FAILED',
        attempt.lockedOut ? 'Exceeded 5 failed attempts; IP locked for 15 minutes' : `Invalid password (${attempt.attemptsLeft} left)`
      );
      if (attempt.lockedOut) {
        res.setHeader('Retry-After', String(attempt.retryAfterSec));
        res.status(429).json({
          error: 'ACCOUNT_LOCKED',
          retryAfterSec: attempt.retryAfterSec,
          message: 'Too many failed attempts. Sign-in locked for 15 minutes.'
        });
        return;
      }
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        attemptsLeft: attempt.attemptsLeft,
        message: `Invalid email or password. ${attempt.attemptsLeft} attempt${attempt.attemptsLeft === 1 ? '' : 's'} remaining before lockout.`
      });
      return;
    }

    if (isTwoFactorEnabled()) {
      if (!totpCode || totpCode.trim().length < 6) {
        res.status(200).json({ requiresTwoFactor: true });
        return;
      }
      const verified = verifySecondFactor(totpCode);
      if (!verified.ok) {
        await waitFailureDelay();
        const attempt = registerFailedAttempt(ip);
        recordAdminAudit(
          'ADMIN_2FA',
          email.toLowerCase(),
          ip,
          attempt.lockedOut ? 'BLOCKED' : 'FAILED',
          'Invalid authenticator or recovery code'
        );
        res.status(attempt.lockedOut ? 429 : 401).json({
          error: attempt.lockedOut ? 'ACCOUNT_LOCKED' : 'INVALID_2FA',
          retryAfterSec: attempt.retryAfterSec,
          attemptsLeft: attempt.attemptsLeft,
          message: attempt.lockedOut
            ? 'Too many failed verification codes. Sign-in locked for 15 minutes.'
            : `Invalid verification code. ${attempt.attemptsLeft} attempt${attempt.attemptsLeft === 1 ? '' : 's'} remaining.`
        });
        return;
      }
      if (verified.usedRecoveryCode) {
        recordAdminAudit(
          'RECOVERY_CODE_USED',
          email.toLowerCase(),
          ip,
          'SUCCESS',
          `Signed in with single-use recovery code (${getRemainingRecoveryCodes()} remaining)`
        );
      }
    }

    clearFailedAttempts(ip);
    const session = createAdminSession(email.toLowerCase(), ip, req.headers['user-agent'] ?? '');
    recordAdminAudit('ADMIN_LOGIN', email.toLowerCase(), ip, 'SUCCESS', 'Authenticated admin session started');
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      idleTimeoutMinutes: session.idleTimeoutMinutes,
      email: email.toLowerCase(),
      twoFactorEnabled: isTwoFactorEnabled()
    });
  });

  app.post('/api/admin/logout', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.rawAdminToken) {
      revokeAdminSession(req.rawAdminToken);
    }
    recordAdminAudit(
      'ADMIN_LOGOUT',
      req.adminSession?.email ?? 'admin',
      getClientIp(req),
      'SUCCESS',
      'Admin session revoked'
    );
    res.json({ signedOut: true });
  });

  app.post('/api/admin/sessions/revoke-all', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const count = revokeAllAdminSessions();
    recordAdminAudit(
      'SESSIONS_REVOKED',
      req.adminSession?.email ?? 'admin',
      getClientIp(req),
      'UPDATED',
      `Revoked ${count} active admin session(s)`
    );
    res.json({ revokedCount: count });
  });

  app.get('/api/admin/overview', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const bookingList = Array.from(bookingStore.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(sanitizeBooking);
    const totalRevenueZmw = bookingList
      .filter((b) => b.status !== 'CANCELLED')
      .reduce((sum, b) => sum + b.totalZmw, 0);
    const totalOpenSuites = lodges.reduce((sum, l) => sum + l.roomsAvailable, 0);

    res.json({
      session: {
        email: req.adminSession?.email ?? 'admin',
        expiresAt: new Date(req.adminSession?.expiresAt ?? Date.now()).toISOString(),
        activeSessions: getActiveSessionCount(),
        mode: getAdminMode(),
        twoFactorEnabled: isTwoFactorEnabled(),
        remainingRecoveryCodes: getRemainingRecoveryCodes()
      },
      metrics: {
        totalBookings: bookingList.length,
        confirmedBookings: bookingList.filter((b) => b.status === 'CONFIRMED').length,
        checkedInBookings: bookingList.filter((b) => b.status === 'CHECKED_IN').length,
        totalRevenueZmw,
        totalOpenSuites,
        totalReviews: reviews.length
      },
      lodges,
      bookings: bookingList,
      reviews,
      auditLog: getAuditLog()
    });
  });

  app.patch('/api/admin/lodges/:id', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const parsed = adminLodgeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_FAILED', message: 'Provide valid suite count (0-100) and nightly ZMW rate (500-250,000).' });
      return;
    }
    const lodge = lodges.find((item) => item.id === req.params.id);
    if (!lodge) {
      res.status(404).json({ error: 'LODGE_NOT_FOUND', message: 'Property not found.' });
      return;
    }
    lodge.roomsAvailable = parsed.data.roomsAvailable;
    lodge.pricePerNightZmw = parsed.data.pricePerNightZmw;
    recordAdminAudit(
      'INVENTORY_UPDATED',
      req.adminSession?.email ?? 'admin',
      getClientIp(req),
      'UPDATED',
      `${lodge.name}: ${lodge.roomsAvailable} suites, K${lodge.pricePerNightZmw.toLocaleString('en-US')}/night`
    );
    res.json({ lodge });
  });

  app.patch('/api/admin/bookings/:id', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const parsed = adminBookingStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_FAILED', message: 'Invalid booking status.' });
      return;
    }
    const record = bookingStore.get(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
      return;
    }
    const previous = record.status;
    record.status = parsed.data.status;
    recordAdminAudit(
      'BOOKING_STATUS_CHANGED',
      req.adminSession?.email ?? 'admin',
      getClientIp(req),
      'UPDATED',
      `${record.bookingReference}: ${previous} -> ${record.status}`
    );
    res.json({ booking: sanitizeBooking(record) });
  });

  app.delete('/api/admin/reviews/:id', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const idx = reviews.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'REVIEW_NOT_FOUND', message: 'Review not found.' });
      return;
    }
    const [removed] = reviews.splice(idx, 1);
    const lodge = lodges.find((item) => item.id === removed.lodgeId);
    if (lodge && lodge.reviewCount > 1) {
      const nextCount = lodge.reviewCount - 1;
      lodge.rating = Math.max(1, Math.min(5, Math.round(((lodge.rating * lodge.reviewCount - removed.rating) / nextCount) * 100) / 100));
      lodge.reviewCount = nextCount;
    }
    recordAdminAudit(
      'REVIEW_MODERATED',
      req.adminSession?.email ?? 'admin',
      getClientIp(req),
      'UPDATED',
      `Removed review "${removed.title}"`
    );
    res.json({ removedId: removed.id });
  });

  app.post('/api/admin/2fa/setup', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const setup = beginTwoFactorSetup(req.adminSession?.email ?? 'admin@istayzm.zm');
    recordAdminAudit(
      '2FA_SETUP_STARTED',
      req.adminSession?.email ?? 'admin',
      getClientIp(req),
      'UPDATED',
      'Generated new TOTP authenticator enrollment secret'
    );
    res.json(setup);
  });

  app.post('/api/admin/2fa/verify', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const parsed = adminTwoFactorVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID_CODE', message: 'Enter a valid 6-digit authenticator code.' });
      return;
    }
    try {
      const result = confirmTwoFactorSetup(parsed.data.code);
      recordAdminAudit(
        '2FA_ENABLED',
        req.adminSession?.email ?? 'admin',
        getClientIp(req),
        'SUCCESS',
        'Two-factor authentication activated with 6 single-use recovery codes'
      );
      res.json({
        enabled: true,
        recoveryCodes: result.recoveryCodes
      });
    } catch (err) {
      res.status(400).json({
        error: 'INVALID_CODE',
        message: err instanceof Error ? err.message : 'Unable to verify authenticator code.'
      });
    }
  });

  app.post('/api/admin/2fa/disable', requireAdminAuth, async (req: AuthenticatedAdminRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const parsed = adminTwoFactorDisableSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_FAILED', message: 'Provide your password and current 6-digit code.' });
      return;
    }
    const email = req.adminSession?.email ?? '';
    const passwordOk = await verifyAdminPassword(email, parsed.data.password);
    const secondOk = verifySecondFactor(parsed.data.code);
    if (!passwordOk || !secondOk.ok) {
      recordAdminAudit('2FA_DISABLE_DENIED', email, getClientIp(req), 'FAILED', 'Invalid re-authentication');
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Password or authenticator code is incorrect.' });
      return;
    }
    disableTwoFactor();
    recordAdminAudit('2FA_DISABLED', email, getClientIp(req), 'UPDATED', 'Two-factor authentication disabled');
    res.json({ enabled: false });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ISTAY ZM server listening on http://localhost:${port}`);
  });
}

startServer();
