import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { AdminOverviewResponse, CurrencyCode } from '../types.ts';
import { formatMoney, formatReadableDate } from '../lib/format.ts';
import {
  bootstrapAdmin,
  deleteAdminReview,
  disableAdminTwoFactor,
  fetchAdminOverview,
  fetchAdminStatus,
  loginAdmin,
  logoutAdmin,
  revokeAllAdminSessions,
  setupAdminTwoFactor,
  updateAdminBookingStatus,
  updateAdminLodge,
  verifyAdminTwoFactor
} from '../lib/api.ts';

interface AdminPortalViewProps {
  currency: CurrencyCode;
  onDataChanged: () => void;
  onExit: () => void;
}

type ConsoleTab = 'inventory' | 'bookings' | 'reviews' | 'security';

export function AdminPortalView({ currency, onDataChanged, onExit }: AdminPortalViewProps) {
  const [mode, setMode] = useState<'loading' | 'bootstrap' | 'claimed' | 'env'>('loading');
  const [emailHint, setEmailHint] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<ConsoleTab>('inventory');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsTotpStep, setNeedsTotpStep] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [consoleNotice, setConsoleNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [draftRooms, setDraftRooms] = useState<Record<string, string>>({});
  const [draftRates, setDraftRates] = useState<Record<string, string>>({});

  const [setupSecret, setSetupSecret] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const loadStatus = useCallback(async () => {
    setStatusError(null);
    try {
      const status = await fetchAdminStatus();
      setMode(status.mode);
      setEmailHint(status.configuredEmailHint);
      if (status.configuredEmailHint) {
        setEmail(status.configuredEmailHint);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to reach admin service.');
      setMode('claimed');
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const loadOverview = useCallback(
    async (token: string) => {
      try {
        const data = await fetchAdminOverview(token);
        setOverview(data);
        const roomsMap: Record<string, string> = {};
        const ratesMap: Record<string, string> = {};
        for (const lodge of data.lodges) {
          roomsMap[lodge.id] = String(lodge.roomsAvailable);
          ratesMap[lodge.id] = String(lodge.pricePerNightZmw);
        }
        setDraftRooms(roomsMap);
        setDraftRates(ratesMap);
      } catch (err) {
        setSessionToken(null);
        setOverview(null);
        setAuthError(err instanceof Error ? err.message : 'Session ended. Please sign in again.');
        void loadStatus();
      }
    },
    [loadStatus]
  );

  const passwordChecks = useMemo(
    () => [
      { label: 'At least 12 characters', ok: password.length >= 12 },
      { label: 'Uppercase letter', ok: /[A-Z]/.test(password) },
      { label: 'Lowercase letter', ok: /[a-z]/.test(password) },
      { label: 'Number', ok: /[0-9]/.test(password) },
      { label: 'Special symbol', ok: /[^A-Za-z0-9]/.test(password) }
    ],
    [password]
  );

  const allPasswordChecksPass = passwordChecks.every((c) => c.ok);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!allPasswordChecksPass) {
      setAuthError('Password must meet all security requirements below.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Password confirmation does not match.');
      return;
    }
    setAuthLoading(true);
    try {
      const result = await bootstrapAdmin(email.trim(), password);
      if (result.token) {
        setSessionToken(result.token);
        setPassword('');
        setConfirmPassword('');
        await loadOverview(result.token);
        setConsoleNotice({
          type: 'ok',
          text: 'Administrator account claimed. Enable two-factor authentication under Security for maximum protection.'
        });
        setActiveTab('security');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to claim admin account.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const result = await loginAdmin(
        email.trim(),
        password,
        needsTotpStep ? totpCode.trim() : undefined
      );
      if (result.requiresTwoFactor) {
        setNeedsTotpStep(true);
        setAuthError(null);
        return;
      }
      if (result.token) {
        setSessionToken(result.token);
        setPassword('');
        setTotpCode('');
        setNeedsTotpStep(false);
        await loadOverview(result.token);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (sessionToken) {
      await logoutAdmin(sessionToken).catch(() => {});
    }
    setSessionToken(null);
    setOverview(null);
    setSetupSecret(null);
    setRecoveryCodes(null);
    setConsoleNotice(null);
    setNeedsTotpStep(false);
    setTotpCode('');
    void loadStatus();
  };

  const handleSaveLodge = async (lodgeId: string) => {
    if (!sessionToken) return;
    setConsoleNotice(null);
    const roomsAvailable = Number(draftRooms[lodgeId]);
    const pricePerNightZmw = Number(draftRates[lodgeId]);
    try {
      await updateAdminLodge(sessionToken, lodgeId, { roomsAvailable, pricePerNightZmw });
      await loadOverview(sessionToken);
      onDataChanged();
      setConsoleNotice({ type: 'ok', text: 'Suite availability and nightly rate updated live.' });
    } catch (err) {
      setConsoleNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update property.'
      });
    }
  };

  const handleBookingStatus = async (
    bookingId: string,
    status: 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED'
  ) => {
    if (!sessionToken) return;
    setConsoleNotice(null);
    try {
      await updateAdminBookingStatus(sessionToken, bookingId, status);
      await loadOverview(sessionToken);
      setConsoleNotice({ type: 'ok', text: `Reservation updated to ${status}.` });
    } catch (err) {
      setConsoleNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update booking.'
      });
    }
  };

  const handleRemoveReview = async (reviewId: string) => {
    if (!sessionToken) return;
    setConsoleNotice(null);
    try {
      await deleteAdminReview(sessionToken, reviewId);
      await loadOverview(sessionToken);
      onDataChanged();
      setConsoleNotice({ type: 'ok', text: 'Review removed and rating recalculated.' });
    } catch (err) {
      setConsoleNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not remove review.'
      });
    }
  };

  const handleStart2fa = async () => {
    if (!sessionToken) return;
    setConsoleNotice(null);
    try {
      const result = await setupAdminTwoFactor(sessionToken);
      setSetupSecret(result);
      setRecoveryCodes(null);
      setVerifyCode('');
    } catch (err) {
      setConsoleNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to start 2FA setup.'
      });
    }
  };

  const handleConfirm2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setConsoleNotice(null);
    try {
      const res = await verifyAdminTwoFactor(sessionToken, verifyCode.trim());
      setRecoveryCodes(res.recoveryCodes);
      setSetupSecret(null);
      setVerifyCode('');
      await loadOverview(sessionToken);
      setConsoleNotice({
        type: 'ok',
        text: 'Two-factor authentication is now enabled. Store your recovery codes somewhere safe.'
      });
    } catch (err) {
      setConsoleNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Invalid verification code.'
      });
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setConsoleNotice(null);
    try {
      await disableAdminTwoFactor(sessionToken, disablePassword, disableCode.trim());
      setDisablePassword('');
      setDisableCode('');
      setRecoveryCodes(null);
      await loadOverview(sessionToken);
      setConsoleNotice({ type: 'ok', text: 'Two-factor authentication disabled.' });
    } catch (err) {
      setConsoleNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to disable 2FA.'
      });
    }
  };

  const handleRevokeAll = async () => {
    if (!sessionToken) return;
    await revokeAllAdminSessions(sessionToken).catch(() => {});
    setSessionToken(null);
    setOverview(null);
    setAuthError('All active admin sessions were revoked. Sign in again to continue.');
    void loadStatus();
  };

  const handleCopyRecoveryCodes = async () => {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setCopiedRecovery(true);
      window.setTimeout(() => setCopiedRecovery(false), 2000);
    } catch {
    }
  };

  if (!sessionToken || !overview) {
    return (
      <section className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-5xl items-center px-4 py-12 sm:px-6">
        <div className="grid w-full grid-cols-1 gap-10 lg:grid-cols-2 lg:items-center">
          <div className="space-y-6">
            <p className="text-xs font-medium text-[#007A4D] dark:text-[#34D399]">
              ISTAY ZM · Operations Security
            </p>
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">
              {mode === 'bootstrap'
                ? 'Set up your administrator account'
                : 'Protected administrator sign-in'}
            </h1>
            <p className="max-w-md text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              {mode === 'bootstrap'
                ? 'Claim this portal once with a strong password to manage Zambia lodge inventory, bookings, reviews, and two-factor authentication.'
                : 'Access live inventory, reservation status, review moderation, and the security audit trail. Sessions remain strictly in memory with idle timeout.'}
            </p>

            <div className="space-y-3 border-t border-[#E6E4DD] pt-6 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
                <span>Salted scrypt password hashing with timing-safe verification</span>
              </div>
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
                <span>Brute-force protection with 15-minute lockout after 5 failed attempts</span>
              </div>
              <div className="flex items-start gap-3">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
                <span>RFC 6238 authenticator app 2FA and single-use recovery codes</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="text-xs font-medium text-slate-600 underline underline-offset-4 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Return to guest booking site
            </button>
          </div>

          <div className="rounded-2xl border border-[#E6E4DD] bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900">
            {mode === 'loading' ? (
              <div className="space-y-4 py-8">
                <div className="h-5 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-11 w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
                <div className="h-11 w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              </div>
            ) : mode === 'bootstrap' ? (
              <form onSubmit={handleBootstrap} className="space-y-4" autoComplete="off">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">First-run admin claim</h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Locks automatically once created. You can override this anytime by setting <span className="font-mono">ADMIN_PASSCODE</span> in Secrets.
                  </p>
                </div>

                <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>Administrator Email</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@istayzm.zm"
                    className="min-h-[44px] w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none focus:ring-2 focus:ring-[#00AA6C]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </label>

                <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <div className="flex items-center justify-between">
                    <span>Strong Password</span>
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    >
                      {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{showPassword ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 12 characters"
                    className="min-h-[44px] w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none focus:ring-2 focus:ring-[#00AA6C]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </label>

                <ul className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                  {passwordChecks.map((check) => (
                    <li
                      key={check.label}
                      className={`flex items-center gap-1.5 ${
                        check.ok ? 'text-[#007A4D] dark:text-[#34D399]' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Check className={`h-3.5 w-3.5 shrink-0 ${check.ok ? 'opacity-100' : 'opacity-30'}`} />
                      <span>{check.label}</span>
                    </li>
                  ))}
                </ul>

                <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>Confirm Password</span>
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="min-h-[44px] w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none focus:ring-2 focus:ring-[#00AA6C]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </label>

                {authError ? (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="min-h-[48px] w-full rounded-lg bg-[#007A4D] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#006640] disabled:opacity-60"
                >
                  {authLoading ? 'Creating Account...' : 'Claim Admin Access'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4" autoComplete="off">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {needsTotpStep ? 'Two-factor verification' : 'Sign in to Admin Console'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {needsTotpStep
                      ? 'Enter the 6-digit code from your authenticator app or a single-use recovery code.'
                      : mode === 'env'
                        ? 'Authenticated against server-configured environment credentials.'
                        : 'Enter your administrator email and password.'}
                  </p>
                </div>

                {statusError ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                    {statusError}
                  </div>
                ) : null}

                {!needsTotpStep ? (
                  <>
                    <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <span>Administrator Email</span>
                      <input
                        required
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={emailHint ?? 'admin@istayzm.zm'}
                        className="min-h-[44px] w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none focus:ring-2 focus:ring-[#00AA6C]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                    </label>

                    <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <div className="flex items-center justify-between">
                        <span>Password</span>
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                        >
                          {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          <span>{showPassword ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                      <input
                        required
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter administrator password"
                        className="min-h-[44px] w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none focus:ring-2 focus:ring-[#00AA6C]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                    </label>
                  </>
                ) : (
                  <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>Authenticator or Recovery Code</span>
                    <input
                      required
                      autoFocus
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="123456 or XXXX-XXXX"
                      className="min-h-[48px] w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-center font-mono text-lg tracking-widest text-slate-900 focus:border-[#00AA6C] focus:outline-none focus:ring-2 focus:ring-[#00AA6C]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                  </label>
                )}

                {authError ? (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                ) : null}

                <div className="flex flex-col gap-2">
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="min-h-[48px] w-full rounded-lg bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#007A4D] disabled:opacity-60 dark:bg-[#00AA6C] dark:text-slate-950 dark:hover:bg-[#34D399]"
                  >
                    {authLoading
                      ? 'Verifying...'
                      : needsTotpStep
                        ? 'Verify & Sign In'
                        : 'Sign In Securely'}
                  </button>

                  {needsTotpStep ? (
                    <button
                      type="button"
                      onClick={() => {
                        setNeedsTotpStep(false);
                        setTotpCode('');
                        setAuthError(null);
                      }}
                      className="min-h-[40px] w-full text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    >
                      Use a different account
                    </button>
                  ) : null}
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E6E4DD] pb-6 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-[#007A4D] dark:text-[#34D399]">
            Admin Console · {overview.session.email} · {overview.session.twoFactorEnabled ? '2FA Active' : '2FA Recommended'}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Hospitality & Security Operations
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Session expires {formatReadableDate(overview.session.expiresAt.slice(0, 10))} · {overview.session.activeSessions} active session{overview.session.activeSessions === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadOverview(sessionToken)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#007A4D] dark:bg-[#00AA6C] dark:text-slate-950 dark:hover:bg-[#34D399]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E6E4DD] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Gross Bookings</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {formatMoney(overview.metrics.totalRevenueZmw, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E6E4DD] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Reservations</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {overview.metrics.totalBookings}
          </p>
        </div>
        <div className="rounded-xl border border-[#E6E4DD] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Open Suites</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {overview.metrics.totalOpenSuites}
          </p>
        </div>
        <div className="rounded-xl border border-[#E6E4DD] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Verified Reviews</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {overview.metrics.totalReviews}
          </p>
        </div>
      </div>

      {consoleNotice ? (
        <div
          className={`mt-5 rounded-xl border px-4 py-3 text-xs font-medium ${
            consoleNotice.type === 'ok'
              ? 'border-[#CFE6D9] bg-[#EAF6F0] text-[#007A4D] dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-[#34D399]'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300'
          }`}
        >
          {consoleNotice.text}
        </div>
      ) : null}

      <div className="mt-6 flex gap-2 overflow-x-auto border-b border-[#E6E4DD] pb-3 dark:border-slate-800">
        {(
          [
            { id: 'inventory', label: 'Suite Inventory' },
            { id: 'bookings', label: `Bookings (${overview.bookings.length})` },
            { id: 'reviews', label: `Reviews (${overview.reviews.length})` },
            { id: 'security', label: 'Security & Audit' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-[#0F172A] text-white dark:bg-[#00AA6C] dark:text-slate-950'
                : 'bg-white text-slate-700 border border-[#E6E4DD] hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'inventory' ? (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-[#E6E4DD] bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[#E6E4DD] bg-[#FAF9F6] text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3.5">Property</th>
                <th className="px-4 py-3.5">Location</th>
                <th className="px-4 py-3.5">Open Suites</th>
                <th className="px-4 py-3.5">Nightly Rate (ZMW)</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E4DD] dark:divide-slate-800">
              {overview.lodges.map((lodge) => (
                <tr key={lodge.id}>
                  <td className="px-5 py-4 font-medium text-slate-900 dark:text-slate-100">{lodge.name}</td>
                  <td className="px-4 py-4 text-xs text-slate-600 dark:text-slate-400">{lodge.destination}</td>
                  <td className="px-4 py-4">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={draftRooms[lodge.id] ?? ''}
                      onChange={(e) =>
                        setDraftRooms((prev) => ({ ...prev, [lodge.id]: e.target.value }))
                      }
                      className="w-20 rounded-lg border border-[#E6E4DD] bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </td>
                  <td className="px-4 py-4">
                    <input
                      type="number"
                      min={500}
                      max={250000}
                      step={50}
                      value={draftRates[lodge.id] ?? ''}
                      onChange={(e) =>
                        setDraftRates((prev) => ({ ...prev, [lodge.id]: e.target.value }))
                      }
                      className="w-28 rounded-lg border border-[#E6E4DD] bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => void handleSaveLodge(lodge.id)}
                      className="min-h-[36px] rounded-lg bg-[#007A4D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#006640]"
                    >
                      Save
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {activeTab === 'bookings' ? (
        <div className="mt-6">
          {overview.bookings.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E4DD] bg-white p-10 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No reservations have been submitted during this server session yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#E6E4DD] bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-[#E6E4DD] bg-[#FAF9F6] text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Ref</th>
                    <th className="px-4 py-3.5">Guest & Masked ID</th>
                    <th className="px-4 py-3.5">Property & Dates</th>
                    <th className="px-4 py-3.5">Total</th>
                    <th className="px-5 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DD] dark:divide-slate-800">
                  {overview.bookings.map((booking) => (
                    <tr key={booking.id}>
                      <td className="px-5 py-4 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {booking.bookingReference}
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{booking.guestDisplayName}</p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {booking.maskedDocument} · {booking.maskedPhone}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-700 dark:text-slate-300">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{booking.lodgeName}</p>
                        <p className="text-slate-500 tabular-nums dark:text-slate-400">
                          {booking.checkIn} → {booking.checkOut}
                        </p>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {formatMoney(booking.totalZmw, currency)}
                      </td>
                      <td className="px-5 py-4">
                        <select
                          value={booking.status}
                          onChange={(e) =>
                            void handleBookingStatus(
                              booking.id,
                              e.target.value as 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED'
                            )
                          }
                          className="rounded-lg border border-[#E6E4DD] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          <option value="CONFIRMED">Confirmed</option>
                          <option value="CHECKED_IN">Checked In</option>
                          <option value="CANCELLED">Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {activeTab === 'reviews' ? (
        <div className="mt-6 space-y-3">
          {overview.reviews.map((review) => (
            <div
              key={review.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-[#E6E4DD] bg-white p-5 sm:flex-row sm:items-start dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <strong className="font-semibold text-slate-900 dark:text-slate-100">{review.authorName}</strong>
                  {' · '}
                  {review.originCity}
                  {' · '}
                  <span className="font-mono tabular-nums">{review.rating.toFixed(1)} / 5</span>
                  {' · '}
                  {review.createdAt}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{review.title}</p>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{review.body}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleRemoveReview(review.id)}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {activeTab === 'security' ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-5 rounded-2xl border border-[#E6E4DD] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Two-Factor Authentication (TOTP)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {overview.session.twoFactorEnabled
                  ? `Active. ${overview.session.remainingRecoveryCodes} single-use recovery code(s) remain.`
                  : 'Protect this admin console with Google Authenticator, Authy, or 1Password.'}
              </p>
            </div>

            {recoveryCodes ? (
              <div className="space-y-3 rounded-xl border border-[#CFE6D9] bg-[#EAF6F0] p-4 dark:border-emerald-900 dark:bg-emerald-950/50">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#007A4D] dark:text-[#34D399]">
                    Save these single-use recovery codes now
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyRecoveryCodes()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#007A4D] underline dark:text-[#34D399]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedRecovery ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs text-slate-900 dark:text-slate-100">
                  {recoveryCodes.map((code) => (
                    <span key={code} className="rounded bg-white px-2.5 py-1.5 text-center border border-[#CFE6D9] dark:border-emerald-900 dark:bg-slate-950">
                      {code}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {!overview.session.twoFactorEnabled ? (
              setupSecret ? (
                <form onSubmit={handleConfirm2fa} className="space-y-4">
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-[#E6E4DD] bg-[#FAF9F6] p-4 sm:flex-row dark:border-slate-800 dark:bg-slate-950">
                    <div className="shrink-0 rounded-lg bg-white p-2.5 shadow-sm">
                      <QRCodeSVG value={setupSecret.otpauthUrl} size={120} level="M" />
                    </div>
                    <div className="min-w-0 flex-1 text-xs text-slate-600 dark:text-slate-400">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">Scan with your authenticator app</p>
                      <p className="mt-1">Or enter this setup key manually:</p>
                      <p className="mt-1 break-all font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {setupSecret.secret}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      required
                      inputMode="numeric"
                      maxLength={6}
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="Enter 6-digit code"
                      className="min-h-[44px] flex-1 rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] rounded-lg bg-[#007A4D] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#006640]"
                    >
                      Verify & Enable
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStart2fa()}
                  className="min-h-[44px] rounded-lg bg-[#007A4D] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#006640]"
                >
                  Enable Two-Factor Authentication
                </button>
              )
            ) : (
              <form onSubmit={handleDisable2fa} className="space-y-3 border-t border-[#E6E4DD] pt-4 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Disable 2FA (re-authentication required)</p>
                <input
                  required
                  type="password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  placeholder="Current admin password"
                  className="min-h-[42px] w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    required
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value)}
                    placeholder="6-digit or recovery code"
                    className="min-h-[42px] flex-1 rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2 font-mono text-xs text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    Disable 2FA
                  </button>
                </div>
              </form>
            )}

            <div className="border-t border-[#E6E4DD] pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => void handleRevokeAll()}
                className="min-h-[42px] w-full rounded-lg border border-red-200 bg-red-50/60 px-4 py-2 text-xs font-semibold text-red-800 hover:bg-red-50 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/80"
              >
                Revoke All Active Admin Sessions
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E6E4DD] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Security Audit Trail</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Recent authentication and management events. Passwords, tokens, and unmasked IDs are never recorded.
            </p>
            <div className="mt-4 max-h-[380px] divide-y divide-[#E6E4DD] overflow-y-auto dark:divide-slate-800">
              {overview.auditLog.map((entry) => (
                <div key={entry.id} className="py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{entry.action}</span>
                    <span
                      className={`font-semibold ${
                        entry.outcome === 'SUCCESS' || entry.outcome === 'UPDATED'
                          ? 'text-[#007A4D] dark:text-[#34D399]'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {entry.outcome}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-400">{entry.detail}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-400 dark:text-slate-500">
                    {entry.actor} · {entry.ip} · {entry.timestamp.replace('T', ' ').slice(0, 19)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
