import { useState } from 'react';
import chickenChillImg from '../assets/images/mascot_chicken_chill_1797071657649.jpg';
import chickenGeprekImg from '../assets/images/mascot_chicken_geprek_1797071661083.jpg';
import chickenRushImg from '../assets/images/mascot_chicken_rush_1797071658521.jpg';
import { GeprekLevel } from '../types/krl';

export type MascotMood = 'chill' | 'rush' | 'geprek';

export function geprekLevelToMood(level?: GeprekLevel): MascotMood {
  if (!level || level <= 2) return 'chill';
  if (level <= 4) return 'rush';
  return 'geprek';
}

export function getMascotQuip(level: GeprekLevel, targetStationName?: string): string {
  switch (level) {
    case 1:
      return 'Masih lengang — bisa duduk santai sampai tujuan.';
    case 2:
      return 'Ramai lancar — berdiri masih lega, pegangan mudah dijangkau.';
    case 3:
      return 'Mulai padat — geser ke tengah gerbong dan peluk tas di depan.';
    case 4:
      return targetStationName
        ? `Padat merayap — mulai merapat ke pintu 1 stasiun sebelum ${targetStationName}.`
        : 'Padat merayap — pegang handgrip erat dan siaga pintu lebih awal.';
    case 5:
      return targetStationName
        ? `Geprek total! Amankan tas di depan dada, bersiap turun sebelum ${targetStationName}.`
        : 'Geprek total! Amankan tas di depan dada dan siaga pintu lebih awal.';
  }
}

const MOOD_IMAGE: Record<MascotMood, { src: string; defaultAlt: string }> = {
  chill: {
    src: chickenChillImg,
    defaultAlt: 'Maskot ayam Geprekka santai membawa kartu KMT dan kopi',
  },
  rush: {
    src: chickenRushImg,
    defaultAlt: 'Maskot ayam Geprekka berpegangan handgrip KRL sambil memeluk tas',
  },
  geprek: {
    src: chickenGeprekImg,
    defaultAlt: 'Maskot ayam Geprekka tergencet padat di jam sibuk KRL',
  },
};

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'h-7 w-7 rounded-full',
  sm: 'h-12 w-12 rounded-xl',
  md: 'h-16 w-16 rounded-2xl',
  lg: 'h-24 w-24 rounded-2xl',
};

interface ChickenMascotProps {
  mood?: MascotMood;
  geprekLevel?: GeprekLevel;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  alt?: string;
  className?: string;
}

export function ChickenMascot({
  mood,
  geprekLevel,
  size = 'md',
  alt,
  className = '',
}: ChickenMascotProps) {
  const resolvedMood = mood ?? geprekLevelToMood(geprekLevel);
  const { src, defaultAlt } = MOOD_IMAGE[resolvedMood];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasFailed = failedSrc === src;

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-neutral-200/90 bg-[#F6F6F4] dark:border-neutral-700/90 dark:bg-[#1E222A] ${SIZE_CLASSES[size]} ${className}`}
    >
      {hasFailed ? (
        <svg
          viewBox="0 0 64 64"
          className="h-full w-full p-1"
          role="img"
          aria-label={alt ?? defaultAlt}
        >
          <circle cx="32" cy="37" r="18" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.5" />
          <path
            d="M25 20c0-5 4-8 7-5 2-4 7-3 7 2 3-1 6 2 4 6-6-2-12-2-18-3z"
            fill="#D92B2B"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="26" cy="34" r="2.2" fill="#18181B" />
          <circle cx="38" cy="34" r="2.2" fill="#18181B" />
          <path
            d="M28 38l4 4 4-4-4-2.5z"
            fill="#F59E0B"
            stroke="#18181B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <img
          src={src}
          alt={alt ?? defaultAlt}
          referrerPolicy="no-referrer"
          loading={size === 'xs' ? 'eager' : 'lazy'}
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover"
        />
      )}
    </div>
  );
}
