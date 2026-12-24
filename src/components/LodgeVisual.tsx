import { useState } from 'react';
import { Waves } from 'lucide-react';
import type { Lodge } from '../types.ts';

interface LodgeVisualProps {
  lodge: Lodge;
  className?: string;
}

export function LodgeVisual({ lodge, className = 'aspect-[4/3] w-full' }: LodgeVisualProps) {
  const [failed, setFailed] = useState(false);

  if (lodge.imageUrl && !failed) {
    return (
      <img
        src={lodge.imageUrl}
        alt={`${lodge.name} in ${lodge.destination}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-cover transition-transform duration-300 group-hover:scale-[1.02]`}
      />
    );
  }

  return (
    <div
      className={`${className} relative overflow-hidden bg-gradient-to-br from-[#0F2942] via-[#134E5E] to-[#1E6068] flex flex-col justify-between p-6 text-white`}
      role="img"
      aria-label={`${lodge.name} lakeside illustration`}
    >
      <svg
        viewBox="0 0 400 220"
        className="absolute inset-0 h-full w-full opacity-35"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <circle cx="310" cy="64" r="38" fill="#FDE68A" fillOpacity="0.45" />
        <path d="M0 132 Q85 96 170 124 T340 112 T400 126 L400 220 L0 220 Z" fill="#0A1F33" fillOpacity="0.55" />
        <path d="M0 156 Q95 142 195 156 T400 148 L400 220 L0 220 Z" fill="#00AA6C" fillOpacity="0.28" />
        <path d="M0 178 Q110 166 220 178 T400 172" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.5" fill="none" />
        <path d="M0 194 Q120 184 250 194 T400 188" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="1.2" fill="none" />
      </svg>
      <div className="relative z-10 flex items-center justify-between text-xs tracking-wide text-white/80">
        <span>{lodge.destination}</span>
        <Waves className="h-4 w-4 text-white/80" />
      </div>
      <div className="relative z-10">
        <p className="font-display text-2xl font-semibold leading-tight text-white">
          Lake Kariba Horizon
        </p>
        <p className="mt-1 text-xs text-white/75">
          {lodge.coordinates.lat.toFixed(3)}° S, {lodge.coordinates.lng.toFixed(3)}° E
        </p>
      </div>
    </div>
  );
}
