import { useState } from 'react';
import { Check, MapPin, ShieldCheck, Sun, Wifi, X } from 'lucide-react';
import type { CurrencyCode, Lodge, ReviewItem } from '../types.ts';
import { CATEGORY_LABELS, formatMoney, TRANSFER_OPTIONS_META } from '../lib/format.ts';
import { createReview } from '../lib/api.ts';
import { BubbleRating } from './BubbleRating.tsx';
import { LodgeVisual } from './LodgeVisual.tsx';

interface LodgeDetailDrawerProps {
  lodge: Lodge | null;
  reviews: ReviewItem[];
  currency: CurrencyCode;
  onClose: () => void;
  onReserve: (lodge: Lodge) => void;
  onReviewAdded: (review: ReviewItem, updatedLodge: Lodge) => void;
}

export function LodgeDetailDrawer({
  lodge,
  reviews,
  currency,
  onClose,
  onReserve,
  onReviewAdded
}: LodgeDetailDrawerProps) {
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [authorName, setAuthorName] = useState('');
  const [originCity, setOriginCity] = useState('');
  const [rating, setRating] = useState(5);
  const [stayType, setStayType] = useState<'Couple' | 'Safari' | 'Business' | 'Family' | 'Solo'>('Safari');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  if (!lodge) return null;

  const lodgeReviews = reviews.filter((r) => r.lodgeId === lodge.id);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setSubmitting(true);
    try {
      const response = await createReview({
        lodgeId: lodge.id,
        authorName,
        originCity,
        rating,
        stayType,
        title,
        body
      });
      onReviewAdded(response.review, response.lodge);
      setAuthorName('');
      setOriginCity('');
      setTitle('');
      setBody('');
      setRating(5);
      setShowReviewForm(false);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to post review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lodge.name}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-[#FAF9F6] shadow-2xl sm:rounded-2xl dark:bg-slate-950">
        <div className="relative h-56 shrink-0 bg-slate-900 sm:h-72">
          <LodgeVisual lodge={lodge} className="h-full w-full" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property details"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-sm hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C] dark:bg-slate-900/90 dark:text-slate-100 dark:hover:bg-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="absolute inset-x-6 bottom-5 text-white">
            <p className="text-xs text-white/80">
              {lodge.province} · {CATEGORY_LABELS[lodge.category]}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold leading-tight sm:text-3xl">
              {lodge.name}
            </h2>
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E4DD] pb-5 dark:border-slate-800">
            <BubbleRating rating={lodge.rating} reviewCount={lodge.reviewCount} size="md" />
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <MapPin className="h-4 w-4 text-[#007A4D] dark:text-[#34D399]" />
              <span>{lodge.destination}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {lodge.coordinates.lat.toFixed(3)}°S, {lodge.coordinates.lng.toFixed(3)}°E
              </span>
            </div>
          </div>

          <p className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">{lodge.description}</p>

          <div className="grid grid-cols-1 gap-4 border-y border-[#E6E4DD] py-5 sm:grid-cols-3 dark:border-slate-800">
            <div className="flex items-start gap-3">
              <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Starlink Connectivity</p>
                <p className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">{lodge.starlinkMbps} Mbps average</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Sun className="mt-0.5 h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Hybrid Solar Power</p>
                <p className="text-xs text-slate-600 dark:text-slate-400">24/7 uninterrupted backup</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Check-in & Out</p>
                <p className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                  {lodge.checkInTime} / {lodge.checkOutTime}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Included Highlights</h3>
              <ul className="mt-3 space-y-2">
                {lodge.highlights.map((item) => (
                  <li key={item} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <Check className="h-4 w-4 shrink-0 text-[#00AA6C]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Available Transfer Logistics</h3>
              <ul className="mt-3 space-y-2">
                {lodge.transferOptions.map((opt) => {
                  const meta = TRANSFER_OPTIONS_META[opt];
                  return (
                    <li key={opt} className="flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-slate-300">
                      <span>{meta.label}</span>
                      <span className="font-mono text-xs text-slate-900 tabular-nums dark:text-slate-100">
                        {meta.costZmw === 0 ? 'Included' : formatMoney(meta.costZmw, currency)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          <div className="border-t border-[#E6E4DD] pt-6 dark:border-slate-800">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                Verified Traveler Reviews ({lodgeReviews.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowReviewForm((prev) => !prev)}
                className="min-h-[40px] whitespace-nowrap rounded-lg border border-[#E6E4DD] bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                {showReviewForm ? 'Cancel' : 'Write a Review'}
              </button>
            </div>

            {showReviewForm ? (
              <form onSubmit={handleSubmitReview} className="mt-4 space-y-3 rounded-xl border border-[#E6E4DD] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    required
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Your name"
                    className="rounded-lg border border-[#E6E4DD] bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  <input
                    required
                    value={originCity}
                    onChange={(e) => setOriginCity(e.target.value)}
                    placeholder="City (e.g. Lusaka, London)"
                    className="rounded-lg border border-[#E6E4DD] bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="rounded-lg border border-[#E6E4DD] bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value={5}>5.0 — Exceptional</option>
                    <option value={4.5}>4.5 — Excellent</option>
                    <option value={4}>4.0 — Very Good</option>
                    <option value={3}>3.0 — Average</option>
                  </select>
                  <select
                    value={stayType}
                    onChange={(e) =>
                      setStayType(e.target.value as 'Couple' | 'Safari' | 'Business' | 'Family' | 'Solo')
                    }
                    className="rounded-lg border border-[#E6E4DD] bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="Safari">Safari</option>
                    <option value="Couple">Couple</option>
                    <option value="Business">Business</option>
                    <option value="Family">Family</option>
                    <option value="Solo">Solo</option>
                  </select>
                </div>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Headline for your stay"
                  className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                <textarea
                  required
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Share highlights about transfers, solar power, Starlink, or wildlife..."
                  className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                {reviewError ? <p className="text-xs font-medium text-red-700 dark:text-red-400">{reviewError}</p> : null}
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] rounded-lg bg-[#007A4D] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#006640] disabled:opacity-60"
                >
                  {submitting ? 'Publishing...' : 'Publish Review'}
                </button>
              </form>
            ) : null}

            <div className="mt-4 space-y-4">
              {lodgeReviews.map((review) => (
                <div key={review.id} className="border-b border-[#E6E4DD] pb-4 last:border-b-0 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      <strong className="font-semibold text-slate-900 dark:text-slate-100">{review.authorName}</strong>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {review.originCity}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {review.stayType}
                    </span>
                    <span className="font-mono tabular-nums">
                      {review.rating.toFixed(1)} / 5 · {review.createdAt}
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">{review.title}</h4>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{review.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-4 border-t border-[#E6E4DD] bg-white px-6 py-4 pb-safe dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lodge.parkFeePerGuestPerDayZmw > 0
                ? `Plus ${formatMoney(lodge.parkFeePerGuestPerDayZmw, currency)}/guest/night DNPW permit (optional)`
                : 'No national park fees apply'}
            </p>
            <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatMoney(lodge.pricePerNightZmw, currency)}
              <span className="ml-1 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">/ night</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onReserve(lodge)}
            className="min-h-[48px] shrink-0 whitespace-nowrap rounded-lg bg-[#007A4D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#006640] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C]"
          >
            Start Booking
          </button>
        </div>
      </div>
    </div>
  );
}
