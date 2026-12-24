import { Heart } from 'lucide-react';
import type { CurrencyCode, Lodge } from '../types.ts';
import { CATEGORY_LABELS, formatMoney } from '../lib/format.ts';
import { BubbleRating } from './BubbleRating.tsx';
import { LodgeVisual } from './LodgeVisual.tsx';

interface LodgeCardProps {
  lodge: Lodge;
  currency: CurrencyCode;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onInspect: (lodge: Lodge) => void;
  onReserve: (lodge: Lodge) => void;
}

export function LodgeCard({
  lodge,
  currency,
  isSaved,
  onToggleSave,
  onInspect,
  onReserve
}: LodgeCardProps) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6E4DD] bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative overflow-hidden bg-slate-100">
        <button
          type="button"
          onClick={() => onInspect(lodge)}
          className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C]"
          aria-label={`View details for ${lodge.name}`}
        >
          <LodgeVisual lodge={lodge} className="aspect-[4/3] w-full" />
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(lodge.id)}
          aria-label={isSaved ? `Remove ${lodge.name} from saved stays` : `Save ${lodge.name}`}
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-slate-900 backdrop-blur-sm transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C]"
        >
          <Heart
            className={`h-4 w-4 ${isSaved ? 'fill-[#DC2626] text-[#DC2626]' : 'text-slate-800'}`}
          />
        </button>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 pb-3 pt-8">
          <p className="text-xs font-medium text-white tabular-nums">
            {lodge.roomsAvailable <= 2
              ? `${lodge.roomsAvailable} suite${lodge.roomsAvailable === 1 ? '' : 's'} left · ${lodge.activeViewers} viewing now`
              : `${lodge.roomsAvailable} suites open · ${lodge.activeViewers} viewing now`}
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="truncate">
            {lodge.destination}
            <span className="mx-1.5" aria-hidden="true">·</span>
            {CATEGORY_LABELS[lodge.category]}
          </span>
          {lodge.travelersChoice ? (
            <span className="shrink-0 font-semibold text-[#007A4D]">Travelers’ Choice</span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onInspect(lodge)}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C] rounded"
        >
          <h3 className="font-display text-xl font-semibold leading-snug text-slate-900 transition-colors group-hover:text-[#007A4D]">
            {lodge.name}
          </h3>
        </button>

        <BubbleRating rating={lodge.rating} reviewCount={lodge.reviewCount} />

        <p className="text-xs leading-relaxed text-slate-600">
          Starlink {lodge.starlinkMbps} Mbps
          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
          24/7 Solar backup
          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
          Peak {lodge.bestSeason}
        </p>

        <div className="mt-auto flex items-end justify-between gap-4 border-t border-[#E6E4DD] pt-4">
          <div>
            <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {formatMoney(lodge.pricePerNightZmw, currency)}
              <span className="ml-1 font-sans text-xs font-normal text-slate-500">/ night</span>
            </p>
            <p className="mt-0.5 text-xs text-[#007A4D]">
              {lodge.parkFeePerGuestPerDayZmw > 0
                ? 'Park permits & transfers integrated'
                : 'Instant confirmation · Free cancel'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onReserve(lodge)}
            className="min-h-[44px] shrink-0 whitespace-nowrap rounded-lg bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#007A4D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AA6C] focus-visible:ring-offset-2"
          >
            Reserve
          </button>
        </div>
      </div>
    </article>
  );
}
