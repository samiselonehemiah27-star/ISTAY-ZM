import { useState } from 'react';
import { Calendar, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { BookingRecord, CurrencyCode } from '../types.ts';
import { formatMoney, formatReadableDate, TRANSFER_OPTIONS_META } from '../lib/format.ts';

interface TripsViewProps {
  bookings: BookingRecord[];
  currency: CurrencyCode;
  onExplore: () => void;
}

export function TripsView({ bookings, currency, onExplore }: TripsViewProps) {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="border-b border-[#E6E4DD] pb-6 dark:border-slate-800">
        <p className="text-xs font-medium text-[#007A4D] dark:text-[#34D399]">Itinerary & Passes</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">
          My Trips
        </h1>
        <p className="mt-2 text-[15px] text-slate-600 dark:text-slate-400">
          Review confirmed stays, DNPW park permit clearances, transfer schedules, and QR check-in passes.
        </p>
      </div>

      {bookings.length === 0 ? (
        <div className="mt-10 flex flex-col items-center rounded-2xl border border-[#E6E4DD] bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
          <Calendar className="h-8 w-8 text-[#007A4D] dark:text-[#34D399]" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
            No upcoming reservations yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Reserve a Zambian hotel or safari lodge to receive an encrypted digital check-in pass with integrated park permits and transfer scheduling.
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="mt-6 min-h-[44px] rounded-lg bg-[#007A4D] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#006640]"
          >
            Explore Stays
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {bookings.map((booking) => {
            const isRevealed = Boolean(revealedIds[booking.id]);
            return (
              <article
                key={booking.id}
                className="overflow-hidden rounded-2xl border border-[#E6E4DD] bg-white dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E4DD] px-6 py-4 text-xs dark:border-slate-800">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {booking.bookingReference}
                  </span>
                  <span className="font-semibold text-[#007A4D] dark:text-[#34D399]">
                    {booking.status} · {booking.includeParkPermits ? 'DNPW permits pre-cleared' : 'Standard entry'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-[1fr_auto]">
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{booking.destination}</p>
                      <h2 className="mt-0.5 font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                        {booking.lodgeName}
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 tabular-nums dark:text-slate-400">
                        {formatReadableDate(booking.checkIn)} → {formatReadableDate(booking.checkOut)}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {booking.nights} night{booking.nights === 1 ? '' : 's'}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {booking.guests} guest{booking.guests === 1 ? '' : 's'}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {booking.rooms} suite{booking.rooms === 1 ? '' : 's'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 border-t border-[#E6E4DD] pt-4 text-xs sm:grid-cols-2 dark:border-slate-800">
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">Guest</p>
                        <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{booking.guestDisplayName}</p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">Masked ID & Contact</p>
                        <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                          {booking.maskedDocument} · {booking.maskedPhone}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">Transfer</p>
                        <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                          {TRANSFER_OPTIONS_META[booking.transferOption].label}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">Total Settled</p>
                        <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatMoney(booking.totalZmw, currency)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
                      <span className="truncate font-mono">{booking.paymentToken}</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#E6E4DD] bg-[#FAF9F6] p-5 md:w-56 dark:border-slate-800 dark:bg-slate-950">
                    {isRevealed ? (
                      <>
                        <div className="rounded-lg bg-white p-2.5 shadow-sm">
                          <QRCodeSVG value={booking.qrCheckInCode} size={118} level="M" />
                        </div>
                        <p className="break-all text-center font-mono text-[11px] text-slate-700 dark:text-slate-300">
                          {booking.qrCheckInCode}
                        </p>
                      </>
                    ) : (
                      <div className="flex h-[138px] w-full flex-col items-center justify-center text-center text-xs text-slate-600 dark:text-slate-400">
                        <p className="font-medium text-slate-900 dark:text-slate-100">QR pass hidden</p>
                        <p className="mt-1 text-slate-500 dark:text-slate-400">Reveal only at lodge check-in</p>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleReveal(booking.id)}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#007A4D] dark:bg-[#00AA6C] dark:text-slate-950 dark:hover:bg-[#34D399]"
                    >
                      {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{isRevealed ? 'Hide Pass' : 'Show QR Pass'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
