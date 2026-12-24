import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Briefcase,
  Compass,
  Lock,
  Radio,
  Search,
  Sparkles
} from 'lucide-react';
import type {
  AppView,
  BookingRecord,
  CurrencyCode,
  LivePulseSnapshot,
  Lodge,
  ReviewItem
} from './types.ts';
import { fetchBookings, fetchCatalog, fetchLivePulse } from './lib/api.ts';
import { loadSavedLodgeIds, persistSavedLodgeIds } from './lib/vaultCrypto.ts';
import { AiSearchView } from './components/AiSearchView.tsx';
import { BookingModal } from './components/BookingModal.tsx';
import { LodgeCard } from './components/LodgeCard.tsx';
import { LodgeDetailDrawer } from './components/LodgeDetailDrawer.tsx';
import { TripsView } from './components/TripsView.tsx';
import { VaultView } from './components/VaultView.tsx';

const HERO_IMAGE = '/src/assets/images/hero_victoria_falls_zambia_1798096594210.jpg';

const CATEGORIES = [
  { key: 'ALL', label: 'All Zambia' },
  { key: 'SAFARI_LODGE', label: 'Safari Lodges' },
  { key: 'RIVER_RESORT', label: 'Zambezi & Lakes' },
  { key: 'BOUTIQUE_HOTEL', label: 'Lusaka Business' },
  { key: 'ECO_CAMP', label: 'Solar Eco-Camps' },
  { key: 'SAVED', label: 'Saved' }
] as const;

export default function App() {
  const [view, setView] = useState<AppView>('explore');
  const [lodges, setLodges] = useState<Lodge[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [pulse, setPulse] = useState<LivePulseSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [category, setCategory] = useState<string>('ALL');
  const [currency, setCurrency] = useState<CurrencyCode>('ZMW');
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedLodgeIds());

  const [heroQuery, setHeroQuery] = useState('');
  const [queuedAiQuery, setQueuedAiQuery] = useState('');

  const [inspectLodge, setInspectLodge] = useState<Lodge | null>(null);
  const [checkoutLodge, setCheckoutLodge] = useState<Lodge | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetchCatalog(), fetchBookings(), fetchLivePulse()])
      .then(([catalog, bookingData, pulseData]) => {
        if (!active) return;
        setLodges(catalog.lodges);
        setReviews(catalog.reviews);
        setBookings(bookingData.bookings);
        setPulse(pulseData);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load properties.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setInterval(() => {
      fetchLivePulse()
        .then((live) => {
          if (!active) return;
          setPulse(live);
          setLodges((prev) =>
            prev.map((lodge) => {
              const snap = live.inventorySnapshot.find((item) => item.id === lodge.id);
              return snap
                ? {
                    ...lodge,
                    roomsAvailable: snap.roomsAvailable,
                    activeViewers: snap.activeViewers
                  }
                : lodge;
            })
          );
        })
        .catch(() => {});
    }, 8000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const filteredLodges = useMemo(() => {
    if (category === 'ALL') return lodges;
    if (category === 'SAVED') return lodges.filter((item) => savedIds.includes(item.id));
    return lodges.filter((item) => item.category === category);
  }, [lodges, category, savedIds]);

  const handleToggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      persistSavedLodgeIds(next);
      return next;
    });
  };

  const handleBooked = (booking: BookingRecord, remainingRooms: number) => {
    setBookings((prev) => [booking, ...prev]);
    setLodges((prev) =>
      prev.map((item) =>
        item.id === booking.lodgeId ? { ...item, roomsAvailable: remainingRooms } : item
      )
    );
  };

  const handleReviewAdded = (review: ReviewItem, updatedLodge: Lodge) => {
    setReviews((prev) => [review, ...prev]);
    setLodges((prev) =>
      prev.map((item) => (item.id === updatedLodge.id ? updatedLodge : item))
    );
    setInspectLodge(updatedLodge);
  };

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQueuedAiQuery(heroQuery.trim());
    setView('search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'explore', label: 'Explore' },
    { id: 'search', label: 'AI Search' },
    { id: 'trips', label: 'Trips' },
    { id: 'vault', label: 'ID Vault' }
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] pb-16 text-[#0F172A] md:pb-0">
      <header className="sticky top-0 z-30 h-14 border-b border-[#E6E4DD] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('explore')}
            className="font-display text-xl font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C]"
          >
            ISTAY ZM
          </button>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#0F172A] ${
                    active ? 'text-[#0F172A]' : 'text-slate-600'
                  }`}
                >
                  {item.label}
                  {item.id === 'trips' && bookings.length > 0 ? ` (${bookings.length})` : ''}
                  {active ? (
                    <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[#00AA6C]" />
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate('search')}
              className="min-h-[40px] whitespace-nowrap shrink-0 rounded-lg bg-[#007A4D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#006640] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C] focus-visible:ring-offset-2"
            >
              Plan a Stay
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {view === 'explore' ? (
          <>
            <section className="relative overflow-hidden bg-[#0F172A]">
              <img
                src={HERO_IMAGE}
                alt="Victoria Falls Mosi-oa-Tunya along the Zambezi River in Zambia at golden hour"
                referrerPolicy="no-referrer"
                className="h-[460px] w-full object-cover sm:h-[500px]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />
              <div className="absolute inset-0 mx-auto flex max-w-6xl flex-col justify-end px-4 pb-10 sm:px-6 sm:pb-14">
                <p className="text-xs font-medium tracking-wide text-white/85">
                  Verified Zambian Hospitality · Livingstone · South Luangwa · Lower Zambezi · Kafue · Lusaka
                </p>
                <h1 className="mt-3 max-w-2xl font-display text-[clamp(2.25rem,4.5vw,3.75rem)] font-semibold leading-[1.08] tracking-tight text-white">
                  Book Zambia’s finest stays in one seamless flow
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/85 sm:text-[15px]">
                  Every reservation integrates DNPW national park permits, 4x4 or charter transfers, verified solar and Starlink specs, and encrypted NRC check-in.
                </p>

                <form
                  onSubmit={handleHeroSearchSubmit}
                  className="mt-6 flex max-w-2xl flex-col gap-2 rounded-2xl bg-white p-2 shadow-xl sm:flex-row sm:items-center sm:rounded-xl"
                >
                  <div className="flex flex-1 items-center gap-3 px-3 py-1.5">
                    <Search className="h-4 w-4 shrink-0 text-slate-500" />
                    <input
                      type="text"
                      value={heroQuery}
                      onChange={(e) => setHeroQuery(e.target.value)}
                      maxLength={280}
                      placeholder="Ask AI: Solar lodge near Livingstone with Starlink..."
                      className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[44px] shrink-0 whitespace-nowrap rounded-lg bg-[#007A4D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#006640]"
                  >
                    Search with AI
                  </button>
                </form>
              </div>
            </section>

            {pulse ? (
              <div className="border-b border-[#E6E4DD] bg-white">
                <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-slate-700 sm:px-6">
                  <div className="flex min-w-0 items-center gap-2">
                    <Radio className="h-4 w-4 shrink-0 text-[#007A4D]" />
                    <span className="truncate">
                      <strong className="font-semibold text-slate-900">Live activity:</strong>{' '}
                      {pulse.recentEvent.message} · {pulse.recentEvent.secondsAgo}s ago
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-slate-600 tabular-nums">
                    {pulse.activeTravelersOnline} travelers browsing now
                  </span>
                </div>
              </div>
            ) : null}

            <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-12">
              <div className="flex flex-col justify-between gap-4 border-b border-[#E6E4DD] pb-5 md:flex-row md:items-center">
                <div className="flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:pb-0">
                  {CATEGORIES.map((cat) => {
                    const active = category === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setCategory(cat.key)}
                        className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#0F172A] text-white'
                            : 'bg-white text-slate-700 border border-[#E6E4DD] hover:border-slate-400'
                        }`}
                      >
                        {cat.label}
                        {cat.key === 'SAVED' && savedIds.length > 0 ? ` (${savedIds.length})` : ''}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrency((prev) => (prev === 'ZMW' ? 'USD' : 'ZMW'))}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 self-start whitespace-nowrap rounded-lg border border-[#E6E4DD] bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 md:self-auto"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5 text-[#007A4D]" />
                  <span className="font-mono">{currency === 'ZMW' ? 'ZMW (K)' : 'USD ($)'}</span>
                </button>
              </div>

              <div className="mt-8 flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                    Verified Stays & Travelers’ Choice
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 tabular-nums">
                    Showing {filteredLodges.length} verified propert{filteredLodges.length === 1 ? 'y' : 'ies'} with live suite availability
                  </p>
                </div>
              </div>

              {loading ? (
                <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((idx) => (
                    <div key={idx} className="h-96 animate-pulse rounded-2xl border border-[#E6E4DD] bg-white" />
                  ))}
                </div>
              ) : loadError ? (
                <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
                  {loadError}
                </div>
              ) : filteredLodges.length === 0 ? (
                <div className="mt-8 rounded-2xl border border-[#E6E4DD] bg-white p-10 text-center">
                  <p className="font-display text-xl font-semibold text-slate-900">
                    No saved properties yet
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Tap the heart on any lodge to keep a shortlist for your trip.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCategory('ALL')}
                    className="mt-5 min-h-[44px] rounded-lg bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#007A4D]"
                  >
                    Browse All Stays
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {filteredLodges.map((lodge) => (
                    <LodgeCard
                      key={lodge.id}
                      lodge={lodge}
                      currency={currency}
                      isSaved={savedIds.includes(lodge.id)}
                      onToggleSave={handleToggleSave}
                      onInspect={setInspectLodge}
                      onReserve={setCheckoutLodge}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="border-t border-[#E6E4DD] bg-white">
              <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-16">
                <h2 className="max-w-xl font-display text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                  Built systematically for travel across Zambia
                </h2>
                <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
                  <div className="border-t border-[#E6E4DD] pt-5">
                    <h3 className="text-base font-semibold text-slate-900">
                      01. Park Permits & Transfers
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      Bundle DNPW national park conservation fees, 4x4 airport pickups, Zambezi river boats, and bush charter seats directly inside checkout.
                    </p>
                  </div>
                  <div className="border-t border-[#E6E4DD] pt-5">
                    <h3 className="text-base font-semibold text-slate-900">
                      02. Verified Power & Starlink
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      Every listing discloses real Starlink throughput, 24/7 hybrid solar backup, and peak wildlife viewing seasons before you reserve.
                    </p>
                  </div>
                  <div className="border-t border-[#E6E4DD] pt-5">
                    <h3 className="text-base font-semibold text-slate-900">
                      03. Guardrailed AI & Encrypted IDs
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      AI searches scrub NRC numbers, phones, and emails first. Checkout encrypts documents with AES-256-GCM and settles via tokenized mobile money.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        ) : null}

        {view === 'search' ? (
          <AiSearchView
            initialQuery={queuedAiQuery}
            allLodges={lodges}
            currency={currency}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onInspect={setInspectLodge}
            onReserve={setCheckoutLodge}
          />
        ) : null}

        {view === 'trips' ? (
          <TripsView
            bookings={bookings}
            currency={currency}
            onExplore={() => navigate('explore')}
          />
        ) : null}

        {view === 'vault' ? <VaultView currency={currency} /> : null}
      </main>

      <footer className="border-t border-[#E6E4DD] bg-[#FAF9F6]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-slate-600 sm:flex-row sm:items-center sm:px-6">
          <div>
            <span className="font-display text-base font-semibold text-slate-900">ISTAY ZM</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>Zambia’s Verified Hotel & Lodge Booking Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className="hover:text-slate-900"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-4 border-t border-[#E6E4DD] bg-white/95 backdrop-blur-md pb-safe md:hidden"
      >
        {(
          [
            { id: 'explore', label: 'Explore', Icon: Compass },
            { id: 'search', label: 'AI Search', Icon: Sparkles },
            { id: 'trips', label: 'Trips', Icon: Briefcase },
            { id: 'vault', label: 'Vault', Icon: Lock }
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-[#007A4D]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <LodgeDetailDrawer
        lodge={inspectLodge}
        reviews={reviews}
        currency={currency}
        onClose={() => setInspectLodge(null)}
        onReserve={(lodge) => {
          setInspectLodge(null);
          setCheckoutLodge(lodge);
        }}
        onReviewAdded={handleReviewAdded}
      />

      <BookingModal
        lodge={checkoutLodge}
        currency={currency}
        onClose={() => setCheckoutLodge(null)}
        onBooked={handleBooked}
        onViewTrips={() => navigate('trips')}
      />
    </div>
  );
}
