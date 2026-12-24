import crypto from 'node:crypto';
import type express from 'express';
import { z } from 'zod';
import { decryptSensitiveField, encryptSensitiveField } from './security.ts';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const SESSION_IDLE_MS = 20 * 60 * 1000;
const SESSION_MAX_MS = 2 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export interface AdminAuditEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  ip: string;
  outcome: 'SUCCESS' | 'BLOCKED' | 'FAILED' | 'UPDATED';
  detail: string;
}

interface AdminSession {
  tokenHash: string;
  email: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  ip: string;
  userAgentHash: string;
}

interface AttemptRecord {
  failures: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

interface ClaimedCredential {
  email: string;
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

interface TwoFactorState {
  enabled: boolean;
  encryptedSecret: string | null;
  pendingEncryptedSecret: string | null;
  recoveryCodeHashes: string[];
}

const sessions = new Map<string, AdminSession>();
const loginAttempts = new Map<string, AttemptRecord>();
const auditLog: AdminAuditEntry[] = [];

let claimedCredential: ClaimedCredential | null = null;
const twoFactorState: TwoFactorState = {
  enabled: false,
  encryptedSecret: null,
  pendingEncryptedSecret: null,
  recoveryCodeHashes: []
};

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPassword(password: string, saltHex: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, Buffer.from(saltHex, 'hex'), 64, (err, derived) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derived.toString('hex'));
    });
  });
}

function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function generateTotpAtCounter(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const buffer = Buffer.alloc(8);
  let remaining = counter;
  for (let i = 7; i >= 0; i -= 1) {
    buffer[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  const hmac = crypto.createHmac('sha1', key).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1000000;
  return String(code).padStart(6, '0');
}

function verifyTotpCode(secretBase32: string, candidate: string): boolean {
  const clean = candidate.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) {
    return false;
  }
  const currentCounter = Math.floor(Date.now() / 30000);
  for (let offset = -1; offset <= 1; offset += 1) {
    const expected = generateTotpAtCounter(secretBase32, currentCounter + offset);
    if (timingSafeEqualString(clean, expected)) {
      return true;
    }
  }
  return false;
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function getEnvAdminEmail(): string {
  return (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
}

export function getAdminMode(): 'env' | 'claimed' | 'bootstrap' {
  if (getEnvPasscode().length > 0) {
    return 'env';
  }
  if (claimedCredential) {
    return 'claimed';
  }
  return 'bootstrap';
}

export function getActiveAdminEmail(): string {
  const envEmail = getEnvAdminEmail();
  if (getEnvPasscode().length > 0) {
    return envEmail || 'admin@istayzm.zm';
  }
  return claimedCredential?.email ?? envEmail;
}

export function recordAdminAudit(
  action: string,
  actor: string,
  ip: string,
  outcome: AdminAuditEntry['outcome'],
  detail: string
): void {
  auditLog.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    action,
    actor,
    ip,
    outcome,
    detail
  });
  if (auditLog.length > 60) {
    auditLog.length = 60;
  }
}

export function getAuditLog(): AdminAuditEntry[] {
  return auditLog.slice(0, 30);
}

export function isTwoFactorEnabled(): boolean {
  return twoFactorState.enabled;
}

export function checkLockout(ip: string): { locked: boolean; retryAfterSec: number } {
  const record = loginAttempts.get(ip);
  if (!record) {
    return { locked: false, retryAfterSec: 0 };
  }
  const now = Date.now();
  if (record.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.ceil((record.lockedUntil - now) / 1000)
    };
  }
  if (record.lockedUntil > 0 && record.lockedUntil <= now) {
    loginAttempts.delete(ip);
  }
  return { locked: false, retryAfterSec: 0 };
}

export function registerFailedAttempt(ip: string): {
  attemptsLeft: number;
  lockedOut: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const existing = loginAttempts.get(ip) ?? { failures: 0, lockedUntil: 0, lastAttemptAt: 0 };
  const failures = existing.failures + 1;
  const lockedOut = failures >= MAX_FAILED_ATTEMPTS;
  const lockedUntil = lockedOut ? now + LOCKOUT_MS : 0;
  loginAttempts.set(ip, { failures, lockedUntil, lastAttemptAt: now });
  return {
    attemptsLeft: Math.max(0, MAX_FAILED_ATTEMPTS - failures),
    lockedOut,
    retryAfterSec: lockedOut ? Math.ceil(LOCKOUT_MS / 1000) : 0
  };
}

export function clearFailedAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

export async function waitFailureDelay(): Promise<void> {
  const jitter = 250 + Math.floor(Math.random() * 200);
  await new Promise((resolve) => setTimeout(resolve, jitter));
}

export const strongPasswordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters.')
  .max(128, 'Password cannot exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must include an uppercase letter.')
  .regex(/[a-z]/, 'Password must include a lowercase letter.')
  .regex(/[0-9]/, 'Password must include a number.')
  .regex(/[^A-Za-z0-9]/, 'Password must include a special symbol.');

export const adminBootstrapSchema = z.object({
  email: z.string().trim().email('Enter a valid administrator email.').max(120),
  password: strongPasswordSchema
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid administrator email.').max(120),
  password: z.string().min(1).max(128),
  totpCode: z.string().trim().max(24).optional()
});

export const adminTwoFactorVerifySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code.')
});

export const adminTwoFactorDisableSchema = z.object({
  password: z.string().min(1).max(128),
  code: z.string().trim().min(6).max(24)
});

export const adminLodgeUpdateSchema = z.object({
  roomsAvailable: z.number().int().min(0).max(100),
  pricePerNightZmw: z.number().int().min(500).max(250000)
});

export const adminBookingStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'CHECKED_IN', 'CANCELLED'])
});

export async function claimBootstrapAdmin(email: string, password: string, ip: string): Promise<string> {
  if (getAdminMode() !== 'bootstrap') {
    throw new Error('Admin account has already been configured.');
  }
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = await hashPassword(password, saltHex);
  claimedCredential = {
    email: email.toLowerCase(),
    saltHex,
    hashHex,
    claimedAt: new Date().toISOString()
  };
  recordAdminAudit('ADMIN_BOOTSTRAP', claimedCredential.email, ip, 'SUCCESS', 'Initial admin credentials claimed');
  return claimedCredential.email;
}

export async function verifyAdminPassword(email: string, password: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  const envPasscode = getEnvPasscode();
  if (envPasscode.length > 0) {
    const envEmail = getEnvAdminEmail();
    const emailMatches = envEmail ? timingSafeEqualString(normalized, envEmail) : normalized.length > 3;
    const passMatches = timingSafeEqualString(password, envPasscode);
    return emailMatches && passMatches;
  }

  if (!claimedCredential) {
    return false;
  }

  const emailMatches = timingSafeEqualString(normalized, claimedCredential.email);
  const candidateHash = await hashPassword(password, claimedCredential.saltHex);
  const passMatches = timingSafeEqualString(candidateHash, claimedCredential.hashHex);
  return emailMatches && passMatches;
}

export function verifySecondFactor(code: string): { ok: boolean; usedRecoveryCode: boolean } {
  if (!twoFactorState.enabled || !twoFactorState.encryptedSecret) {
    return { ok: true, usedRecoveryCode: false };
  }
  const secret = decryptSensitiveField(twoFactorState.encryptedSecret);
  if (verifyTotpCode(secret, code)) {
    return { ok: true, usedRecoveryCode: false };
  }

  const normalizedRecovery = code.trim().toUpperCase().replace(/\s+/g, '');
  const recoveryHash = hashToken(normalizedRecovery);
  const idx = twoFactorState.recoveryCodeHashes.findIndex((h) => timingSafeEqualString(h, recoveryHash));
  if (idx >= 0) {
    twoFactorState.recoveryCodeHashes.splice(idx, 1);
    return { ok: true, usedRecoveryCode: true };
  }
  return { ok: false, usedRecoveryCode: false };
}

export function beginTwoFactorSetup(email: string): { secret: string; otpauthUrl: string } {
  const rawSecret = crypto.randomBytes(20);
  const base32Secret = base32Encode(rawSecret);
  twoFactorState.pendingEncryptedSecret = encryptSensitiveField(base32Secret);
  const issuer = encodeURIComponent('ISTAY ZM Admin');
  const label = encodeURIComponent(`${issuer}:${email}`);
  const otpauthUrl = `otpauth://totp/${label}?secret=${base32Secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
  return { secret: base32Secret, otpauthUrl };
}

export function confirmTwoFactorSetup(code: string): { recoveryCodes: string[] } {
  if (!twoFactorState.pendingEncryptedSecret) {
    throw new Error('Start 2FA setup before verifying a code.');
  }
  const secret = decryptSensitiveField(twoFactorState.pendingEncryptedSecret);
  if (!verifyTotpCode(secret, code)) {
    throw new Error('Invalid 6-digit code. Check your authenticator app clock and try again.');
  }
  const recoveryCodes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
    const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
    const formatted = `${partA}-${partB}`;
    recoveryCodes.push(formatted);
    hashes.push(hashToken(formatted));
  }
  twoFactorState.enabled = true;
  twoFactorState.encryptedSecret = twoFactorState.pendingEncryptedSecret;
  twoFactorState.pendingEncryptedSecret = null;
  twoFactorState.recoveryCodeHashes = hashes;
  return { recoveryCodes };
}

export function disableTwoFactor(): void {
  twoFactorState.enabled = false;
  twoFactorState.encryptedSecret = null;
  twoFactorState.pendingEncryptedSecret = null;
  twoFactorState.recoveryCodeHashes = [];
}

export function getRemainingRecoveryCodes(): number {
  return twoFactorState.recoveryCodeHashes.length;
}

export function createAdminSession(
  email: string,
  ip: string,
  userAgent: string
): { token: string; expiresAt: string; idleTimeoutMinutes: number } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const now = Date.now();
  const expiresAt = now + SESSION_MAX_MS;
  sessions.set(tokenHash, {
    tokenHash,
    email,
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
    ip,
    userAgentHash: hashToken(userAgent)
  });
  return {
    token,
    expiresAt: new Date(expiresAt).toISOString(),
    idleTimeoutMinutes: Math.floor(SESSION_IDLE_MS / 60000)
  };
}

export function getActiveSessionCount(): number {
  const now = Date.now();
  for (const [hash, session] of sessions.entries()) {
    if (now > session.expiresAt || now - session.lastSeenAt > SESSION_IDLE_MS) {
      sessions.delete(hash);
    }
  }
  return sessions.size;
}

export function revokeAdminSession(token: string): void {
  sessions.delete(hashToken(token));
}

export function revokeAllAdminSessions(): number {
  const count = sessions.size;
  sessions.clear();
  return count;
}

export interface AuthenticatedAdminRequest extends express.Request {
  adminSession?: AdminSession;
  rawAdminToken?: string;
}

export function requireAdminAuth(
  req: AuthenticatedAdminRequest,
  res: express.Response,
  next: express.NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Admin sign-in is required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (token.length < 32) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid session token.' });
    return;
  }

  const tokenHash = hashToken(token);
  const session = sessions.get(tokenHash);
  if (!session) {
    res.status(401).json({ error: 'SESSION_EXPIRED', message: 'Session expired or revoked. Please sign in again.' });
    return;
  }

  const now = Date.now();
  if (now > session.expiresAt || now - session.lastSeenAt > SESSION_IDLE_MS) {
    sessions.delete(tokenHash);
    res.status(401).json({ error: 'SESSION_EXPIRED', message: 'Session timed out due to inactivity.' });
    return;
  }

  const uaHash = hashToken(req.headers['user-agent'] ?? '');
  if (!timingSafeEqualString(session.userAgentHash, uaHash)) {
    sessions.delete(tokenHash);
    res.status(401).json({ error: 'SESSION_INVALID', message: 'Session verification failed. Please sign in again.' });
    return;
  }

  session.lastSeenAt = now;
  req.adminSession = session;
  req.rawAdminToken = token;
  next();
}
