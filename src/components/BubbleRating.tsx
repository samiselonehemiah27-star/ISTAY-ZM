interface BubbleRatingProps {
  rating: number;
  reviewCount: number;
  size?: 'sm' | 'md';
}

export function BubbleRating({ rating, reviewCount, size = 'sm' }: BubbleRatingProps) {
  const full = Math.floor(rating);
  const hasHalf = rating - full >= 0.4;
  const bubbleClass = size === 'md' ? 'h-3 w-3' : 'h-2.5 w-2.5';

  return (
    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
      <div className="flex items-center gap-1" aria-label={`Rated ${rating.toFixed(1)} out of 5`}>
        {[1, 2, 3, 4, 5].map((index) => {
          const filled = index <= full;
          const half = !filled && hasHalf && index === full + 1;
          return (
            <span
              key={index}
              className={`${bubbleClass} inline-block rounded-full border border-[#00AA6C] ${
                filled
                  ? 'bg-[#00AA6C]'
                  : half
                    ? 'bg-gradient-to-r from-[#00AA6C] from-50% to-transparent to-50%'
                    : 'bg-transparent'
              }`}
            />
          );
        })}
      </div>
      <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">{rating.toFixed(1)}</span>
      <span className="text-slate-500 tabular-nums dark:text-slate-400">({reviewCount.toLocaleString('en-US')})</span>
    </div>
  );
}
