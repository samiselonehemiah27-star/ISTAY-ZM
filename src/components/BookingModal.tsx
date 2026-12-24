import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plane,
  ShieldCheck,
  Smartphone,
  X
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type {
  BookingRecord,
  CurrencyCode,
  Lodge,
  PaymentMethod,
  TransferOption
} from '../types.ts';
import {
  addDaysIso,
  formatMoney,
  formatReadableDate,
  PAYMENT_METHODS_META,
  TRANSFER_OPTIONS_META
} from '../lib/format.ts';
import { createBooking } from '../lib/api.ts';
import { hasEncryptedVault, unlockEncryptedVault } from '../lib/vaultCrypto.ts';

interface BookingModalProps {
  lodge: Lodge | null;
  currency: CurrencyCode;
  onClose: () => void;
  onBooked: (booking: BookingRecord, remainingRooms: number) => void;
  onViewTrips: () => void;
}

export function BookingModal({
  lodge,
  currency,
  onClose,
  onBooked,
  onViewTrips
}: BookingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [checkIn, setCheckIn] = useState(addDaysIso(3));
  const [nights, setNights] = useState(2);
  const [guests, setGuests] = useState(2);
  const [rooms, setRooms] = useState(1);
  const [includeParkPermits, setIncludeParkPermits] = useState(true);
  const [transferOption, setTransferOption] = useState<TransferOption>('NONE');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MTN_MOMO');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+260971234567');
  const [docType, setDocType] = useState<'ZAMBIAN_NRC' | 'PASSPORT'>('ZAMBIAN_NRC');
  const [docNumber, setDocNumber] = useState('');
  const [showDoc, setShowDoc] = useState(false);

  const [vaultPinPrompt, setVaultPinPrompt] = useState(false);
  const [vaultPin, setVaultPin] = useState('');
  const [vaultError, setVaultError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<BookingRecord | null>(null);

  useEffect(() => {
    if (lodge) {
      setStep(1);
      setCheckIn(addDaysIso(3));
      setNights(2);
      setGuests(2);
      setRooms(1);
      setIncludeParkPermits(lodge.parkFeePerGuestPerDayZmw > 0);
      setTransferOption(lodge.transferOptions[0] ?? 'NONE');
      setError(null);
      setConfirmed(null);
      setVaultPinPrompt(false);
      setVaultPin('');
      setVaultError(null);
    }
  }, [lodge]);

  const checkOut = useMemo(() => addDaysIso(nights, checkIn), [checkIn, nights]);

  const pricing = useMemo(() => {
    if (!lodge) {
      return { roomZmw: 0, parkZmw: 0, transferZmw: 0, feeZmw: 0, totalZmw: 0 };
    }
    const roomZmw = lodge.pricePerNightZmw * nights * rooms;
    const parkZmw =
      includeParkPermits && lodge.parkFeePerGuestPerDayZmw > 0
        ? lodge.parkFeePerGuestPerDayZmw * guests * nights
        : 0;
    const transferZmw = TRANSFER_OPTIONS_META[transferOption].costZmw;
    const feeZmw = Math.round(roomZmw * 0.04);
    return {
      roomZmw,
      parkZmw,
      transferZmw,
      feeZmw,
      totalZmw: roomZmw + parkZmw + transferZmw + feeZmw
    };
  }, [lodge, nights, rooms, guests, includeParkPermits, transferOption]);

  if (!lodge) return null;

  const handleVaultAutofill = async () => {
    setVaultError(null);
    if (!hasEncryptedVault()) {
      setVaultError('No saved identity found yet. Save your NRC or Passport in ID Vault first.');
      return;
    }
    if (!vaultPinPrompt) {
      setVaultPinPrompt(true);
      return;
    }
    try {
      const profile = await unlockEncryptedVault(vaultPin.trim());
      setFullName(profile.fullName);
      setEmail(profile.email);
      setPhone(profile.phone);
      setDocType(profile.documentType);
      setDocNumber(profile.documentNumber);
      setVaultPin('');
      setVaultPinPrompt(false);
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Unable to unlock vault.');
    }
  };

  const handleStepTwoNext = () => {
    setError(null);
    if (fullName.trim().length < 3) {
      setError('Enter your full legal name as printed on your NRC or Passport.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address for your digital boarding pass.');
      return;
    }
    if (!/^(?:\+260|0)(?:9[567]|7[567])\d{7}$/.test(phone.trim())) {
      setError('Use a valid Zambian mobile number (e.g. +260971234567).');
      return;
    }
    if (docNumber.trim().length < 6 || !/^[A-Za-z0-9/ -]+$/.test(docNumber.trim())) {
      setError('Enter a valid NRC (e.g. 245678/10/1) or Passport number.');
      return;
    }
    setStep(3);
  };

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const idempotencyKey = `istay-${lodge.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await createBooking(
        {
          lodgeId: lodge.id,
          checkIn,
          checkOut,
          guests,
          rooms,
          includeParkPermits: lodge.parkFeePerGuestPerDayZmw > 0 ? includeParkPermits : false,
          transferOption,
          currency,
          paymentMethod,
          guestFullName: fullName.trim(),
          guestEmail: email.trim(),
          guestPhone: phone.trim(),
          identityDocumentType: docType,
          identityDocumentNumber: docNumber.trim()
        },
        idempotencyKey
      );
      setConfirmed(res.booking);
      onBooked(res.booking, res.remainingRooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Reserve ${lodge.name}`}
    >
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-[#FAF9F6] shadow-2xl sm:rounded-2xl dark:bg-slate-950">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#E6E4DD] bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#007A4D] dark:text-[#34D399]">
              {confirmed ? 'Reservation Confirmed' : `Step ${step} of 3 · Systematic Checkout`}
            </p>
            <h2 className="truncate font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              {lodge.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E6E4DD] text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {confirmed ? (
            <div className="space-y-6">
              <div className="flex items-start gap-3 rounded-xl bg-[#EAF6F0] p-4 text-[#007A4D] dark:bg-emerald-950/60 dark:text-[#34D399]">
                <Check className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">
                    Booking {confirmed.bookingReference} is confirmed
                  </p>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                    Your identity document was encrypted with AES-256-GCM and a single-use HMAC payment token was generated.
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#E6E4DD] bg-white p-6 sm:flex-row sm:items-start dark:border-slate-800 dark:bg-slate-900">
                <div className="shrink-0 rounded-xl border border-[#E6E4DD] bg-white p-3">
                  <QRCodeSVG value={confirmed.qrCheckInCode} size={132} level="M" />
                </div>
                <div className="min-w-0 flex-1 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  <p className="font-mono text-xs font-medium text-[#007A4D] dark:text-[#34D399]">{confirmed.qrCheckInCode}</p>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{confirmed.guestDisplayName}</p>
                  <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
                    {formatReadableDate(confirmed.checkIn)} → {formatReadableDate(confirmed.checkOut)} · {confirmed.nights} night{confirmed.nights === 1 ? '' : 's'} · {confirmed.guests} guest{confirmed.guests === 1 ? '' : 's'}
                  </p>
                  <div className="grid grid-cols-1 gap-1 border-t border-[#E6E4DD] pt-3 text-xs dark:border-slate-800">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Masked ID</span>
                      <span className="font-mono text-slate-900 dark:text-slate-100">{confirmed.maskedDocument}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Park Permits</span>
                      <span className="text-slate-900 dark:text-slate-100">
                        {confirmed.includeParkPermits ? 'Pre-cleared (DNPW)' : 'Not required'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Transfer</span>
                      <span className="text-slate-900 dark:text-slate-100">{TRANSFER_OPTIONS_META[confirmed.transferOption].label}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Total Settled</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {formatMoney(confirmed.totalZmw, confirmed.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-lg border border-[#E6E4DD] bg-white px-5 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Continue Exploring
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewTrips();
                  }}
                  className="min-h-[44px] rounded-lg bg-[#007A4D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006640]"
                >
                  View in My Trips
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {step === 1 ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <span>Check-in date</span>
                      <input
                        type="date"
                        value={checkIn}
                        min={addDaysIso(1)}
                        onChange={(e) => setCheckIn(e.target.value)}
                        className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <div className="rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Check-out date</p>
                      <p className="mt-0.5 text-sm font-medium text-slate-900 tabular-nums dark:text-slate-100">
                        {formatReadableDate(checkOut)}
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-[#E6E4DD] rounded-xl border border-[#E6E4DD] bg-white px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                    <Stepper label="Nights" value={nights} min={1} max={14} onChange={setNights} />
                    <Stepper label="Guests" value={guests} min={1} max={8} onChange={setGuests} />
                    <Stepper
                      label="Suites / Rooms"
                      value={rooms}
                      min={1}
                      max={Math.max(1, lodge.roomsAvailable)}
                      onChange={setRooms}
                    />
                  </div>

                  {lodge.parkFeePerGuestPerDayZmw > 0 ? (
                    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#CFE6D9] bg-[#EAF6F0] p-4 dark:border-emerald-900 dark:bg-emerald-950/50">
                      <div>
                        <p className="text-sm font-semibold text-[#007A4D] dark:text-[#34D399]">
                          Pre-clear DNPW National Park Permits
                        </p>
                        <p className="mt-0.5 text-xs text-slate-700 tabular-nums dark:text-slate-300">
                          {formatMoney(lodge.parkFeePerGuestPerDayZmw, currency)} per guest per night, bundled digitally for gate entry
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={includeParkPermits}
                        onChange={(e) => setIncludeParkPermits(e.target.checked)}
                        className="h-5 w-5 rounded accent-[#007A4D]"
                      />
                    </label>
                  ) : null}

                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Transfer Logistics</h3>
                    <div className="space-y-2">
                      {lodge.transferOptions.map((opt) => {
                        const meta = TRANSFER_OPTIONS_META[opt];
                        const active = transferOption === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setTransferOption(opt)}
                            className={`flex w-full items-center justify-between gap-4 rounded-xl border p-4 text-left transition-colors ${
                              active
                                ? 'border-[#00AA6C] bg-[#EAF6F0] dark:bg-emerald-950/50'
                                : 'border-[#E6E4DD] bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <Plane
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  active ? 'text-[#007A4D] dark:text-[#34D399]' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              />
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{meta.label}</p>
                                <p className="text-xs text-slate-600 dark:text-slate-400">{meta.detail}</p>
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                              {meta.costZmw === 0 ? 'Included' : formatMoney(meta.costZmw, currency)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}

              {step === 2 ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-xl bg-[#EAF6F0] p-4 dark:bg-emerald-950/50">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      Zambian hospitality compliance requires a verified NRC or Passport. Numbers are encrypted via AES-256-GCM on submission and never exposed in logs or AI prompts.
                    </p>
                  </div>

                  <div className="space-y-2 rounded-xl border border-[#E6E4DD] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <KeyRound className="h-4 w-4 text-[#007A4D] dark:text-[#34D399]" />
                        <span>Autofill from Encrypted ID Vault</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleVaultAutofill}
                        className="min-h-[40px] rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#007A4D] dark:bg-[#00AA6C] dark:text-slate-950 dark:hover:bg-[#34D399]"
                      >
                        {vaultPinPrompt ? 'Unlock & Fill' : 'Use Vault'}
                      </button>
                    </div>
                    {vaultPinPrompt ? (
                      <input
                        type="password"
                        inputMode="numeric"
                        value={vaultPin}
                        onChange={(e) => setVaultPin(e.target.value)}
                        placeholder="Enter your Vault PIN"
                        className="mt-2 w-full rounded-lg border border-[#E6E4DD] bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                    ) : null}
                    {vaultError ? <p className="text-xs text-red-700 dark:text-red-400">{vaultError}</p> : null}
                  </div>

                  <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>Full Legal Name</span>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Mwansa Banda"
                      className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <span>Email for QR Pass</span>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="mwansa@example.zm"
                        className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                    </label>
                    <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <span>Zambian Mobile / WhatsApp</span>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+260971234567"
                        className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Document Type</span>
                    <div className="grid grid-cols-2 gap-2">
                      {(['ZAMBIAN_NRC', 'PASSPORT'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setDocType(t)}
                          className={`min-h-[44px] rounded-lg border text-xs font-semibold transition-colors ${
                            docType === t
                              ? 'border-[#00AA6C] bg-[#EAF6F0] text-[#007A4D] dark:bg-emerald-950/50 dark:text-[#34D399]'
                              : 'border-[#E6E4DD] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {t === 'ZAMBIAN_NRC' ? 'Zambian NRC' : 'International Passport'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <div className="flex items-center justify-between">
                      <span>
                        {docType === 'ZAMBIAN_NRC'
                          ? 'NRC Number (e.g. 245678/10/1)'
                          : 'Passport Number'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowDoc((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                      >
                        {showDoc ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        <span>{showDoc ? 'Mask' : 'Show'}</span>
                      </button>
                    </div>
                    <input
                      type={showDoc ? 'text' : 'password'}
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      placeholder={docType === 'ZAMBIAN_NRC' ? '245678/10/1' : 'ZM123456'}
                      className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                  </label>
                </div>
              ) : null}

              {step === 3 ? (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Payment Settlement</h3>
                    {(['MTN_MOMO', 'AIRTEL_MONEY', 'ZAMTEL_MONEY', 'CARD_TOKEN'] as const).map(
                      (pm) => {
                        const meta = PAYMENT_METHODS_META[pm];
                        const active = paymentMethod === pm;
                        const Icon = pm === 'CARD_TOKEN' ? CreditCard : Smartphone;
                        return (
                          <button
                            key={pm}
                            type="button"
                            onClick={() => setPaymentMethod(pm)}
                            className={`flex w-full items-center justify-between gap-4 rounded-xl border p-4 text-left transition-colors ${
                              active
                                ? 'border-[#00AA6C] bg-[#EAF6F0] dark:bg-emerald-950/50'
                                : 'border-[#E6E4DD] bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <Icon
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  active ? 'text-[#007A4D] dark:text-[#34D399]' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              />
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{meta.label}</p>
                                <p className="text-xs text-slate-600 dark:text-slate-400">{meta.detail}</p>
                              </div>
                            </div>
                            {active ? <Check className="h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" /> : null}
                          </button>
                        );
                      }
                    )}
                  </div>

                  <div className="space-y-2 rounded-xl border border-[#E6E4DD] bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-400">
                      <span>
                        {rooms} suite{rooms === 1 ? '' : 's'} × {nights} night{nights === 1 ? '' : 's'}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatMoney(pricing.roomZmw, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-400">
                      <span>DNPW National Park Permits</span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatMoney(pricing.parkZmw, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-400">
                      <span>Transfer Logistics</span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatMoney(pricing.transferZmw, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-400">
                      <span>Escrow & Protection Fee (4%)</span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatMoney(pricing.feeZmw, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 border-t border-[#E6E4DD] pt-3 text-base font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                      <span>Total Due</span>
                      <span className="font-mono tabular-nums text-[#007A4D] dark:text-[#34D399]">
                        {formatMoney(pricing.totalZmw, currency)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
                    <p>
                      No raw card numbers or mobile money PINs are stored. Submissions are idempotent to prevent duplicate charges on fluctuating mobile networks.
                    </p>
                  </div>
                </div>
              ) : null}

              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                  {error}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {!confirmed ? (
          <div className="flex shrink-0 items-center justify-between gap-4 border-t border-[#E6E4DD] bg-white px-6 py-4 pb-safe dark:border-slate-800 dark:bg-slate-900">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Estimated Total</p>
              <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {formatMoney(pricing.totalZmw, currency)}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep((prev) => (prev === 3 ? 2 : 1));
                  }}
                  className="min-h-[44px] rounded-lg border border-[#E6E4DD] bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Back
                </button>
              ) : null}
              {step === 1 ? (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[44px] rounded-lg bg-[#0F172A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#007A4D] dark:bg-[#00AA6C] dark:text-slate-950 dark:hover:bg-[#34D399]"
                >
                  Continue
                </button>
              ) : null}
              {step === 2 ? (
                <button
                  type="button"
                  onClick={handleStepTwoNext}
                  className="min-h-[44px] rounded-lg bg-[#0F172A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#007A4D] dark:bg-[#00AA6C] dark:text-slate-950 dark:hover:bg-[#34D399]"
                >
                  Review Payment
                </button>
              ) : null}
              {step === 3 ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirm}
                  className="min-h-[44px] rounded-lg bg-[#007A4D] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#006640] disabled:opacity-60"
                >
                  {submitting ? 'Confirming...' : 'Authorize & Book'}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between py-3">
      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6E4DD] text-base font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          −
        </button>
        <span className="w-6 text-center font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6E4DD] text-base font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          +
        </button>
      </div>
    </div>
  );
}
