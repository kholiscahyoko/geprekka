import { ReactNode, createContext, useContext, useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import { GEPREK_META, KRL_LINES, getGeprekDescription } from '../data/krlData';
import { GeprekLevel, LineId } from '../types/krl';

export type GeprekScaleStyle = 'flame' | 'chili' | 'bar';

interface ScaleStyleContextValue {
  style: GeprekScaleStyle;
  setStyle: (next: GeprekScaleStyle) => void;
}

const SCALE_STORAGE_KEY = 'geprekka_scale_style';

const ScaleStyleContext = createContext<ScaleStyleContextValue>({
  style: 'flame',
  setStyle: () => {},
});

export function ScaleStyleProvider({ children }: { children: ReactNode }) {
  const [style, setStyle] = useState<GeprekScaleStyle>(() => {
    const saved = localStorage.getItem(SCALE_STORAGE_KEY);
    if (saved === 'flame' || saved === 'chili' || saved === 'bar') return saved;
    return 'flame';
  });

  useEffect(() => {
    localStorage.setItem(SCALE_STORAGE_KEY, style);
  }, [style]);

  return (
    <ScaleStyleContext.Provider value={{ style, setStyle }}>
      {children}
    </ScaleStyleContext.Provider>
  );
}

export function useScaleStyle() {
  return useContext(ScaleStyleContext);
}

function ChiliGlyph({
  active,
  color,
  sizeClass,
}: {
  active: boolean;
  color: string;
  sizeClass: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={`${sizeClass} shrink-0 transition-transform`}
    >
      {/* Stem */}
      <path
        d="M12.5 3.5C13.6 3.5 14.6 4.1 15 5"
        stroke={active ? '#16A34A' : 'currentColor'}
        strokeWidth="1.6"
        strokeLinecap="round"
        className={active ? '' : 'text-neutral-300 dark:text-neutral-700'}
      />
      {/* Curved chili body */}
      <path
        d="M14.6 6.2C15.5 7.4 15.1 10.2 13.3 12.8C11.4 15.4 8.2 17 5.2 17.1C4.5 17.1 4.2 16.4 4.7 15.9C6.8 14.2 8.7 11.7 9.8 8.9C10.5 7.1 11.7 5.4 13.4 5.4C13.9 5.4 14.3 5.7 14.6 6.2Z"
        fill={active ? color : 'currentColor'}
        className={active ? '' : 'text-neutral-200 dark:text-neutral-800'}
      />
    </svg>
  );
}

interface GeprekMeterProps {
  level: GeprekLevel;
  compact?: boolean;
  minimal?: boolean;
  showDescription?: boolean;
  overrideStyle?: GeprekScaleStyle;
  lineId?: LineId;
  targetStationName?: string;
}

export function GeprekMeter({
  level,
  compact = false,
  minimal = false,
  showDescription = false,
  overrideStyle,
  lineId,
  targetStationName,
}: GeprekMeterProps) {
  const { style: contextStyle } = useScaleStyle();
  const activeStyle = overrideStyle ?? contextStyle;
  const meta = GEPREK_META[level];
  const segments: GeprekLevel[] = [1, 2, 3, 4, 5];

  if (minimal) {
    return (
      <span
        role="meter"
        aria-label={`Tingkat kepadatan ${meta.label}`}
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={level}
        title={meta.label}
        className={`inline-flex min-w-0 max-w-full items-center gap-1 text-xs font-semibold ${meta.colorClass}`}
      >
        {activeStyle === 'flame' ? (
          <Flame
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: meta.barColor, fill: meta.barColor }}
          />
        ) : activeStyle === 'chili' ? (
          <ChiliGlyph active color={meta.barColor} sizeClass="h-3.5 w-3.5" />
        ) : (
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: meta.barColor }}
          />
        )}
        <span className="truncate font-semibold">{meta.shortLabel}</span>
      </span>
    );
  }

  return (
    <div className={compact ? 'inline-flex items-center gap-2' : 'flex flex-col gap-1.5'}>
      <div className="flex items-center gap-2">
        <div
          className={`flex items-center ${activeStyle === 'bar' ? 'gap-1' : 'gap-0.5'}`}
          role="meter"
          aria-label={`Tingkat kepadatan ${meta.label}`}
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={level}
        >
          {segments.map((seg) => {
            const active = seg <= level;

            if (activeStyle === 'flame') {
              return (
                <Flame
                  key={seg}
                  aria-hidden="true"
                  className={`${
                    compact ? 'h-3.5 w-3.5' : 'h-4 w-4'
                  } shrink-0 transition-colors ${
                    active ? '' : 'text-neutral-200 dark:text-neutral-800'
                  }`}
                  style={active ? { color: meta.barColor, fill: meta.barColor } : undefined}
                />
              );
            }

            if (activeStyle === 'chili') {
              return (
                <ChiliGlyph
                  key={seg}
                  active={active}
                  color={meta.barColor}
                  sizeClass={compact ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'}
                />
              );
            }

            return (
              <span
                key={seg}
                className={`block rounded-xs transition-colors ${
                  compact ? 'h-2.5 w-2' : 'h-3 w-4'
                }`}
                style={{
                  backgroundColor: active ? meta.barColor : undefined,
                }}
              >
                {!active && (
                  <span className="block h-full w-full rounded-xs bg-neutral-200 dark:bg-neutral-800" />
                )}
              </span>
            );
          })}
        </div>

        <span
          className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
            compact ? 'text-xs' : 'text-sm'
          } ${meta.colorClass}`}
        >
          <span aria-hidden="true" className={compact ? 'text-xs leading-none' : 'text-sm leading-none'}>
            {meta.emoji}
          </span>
          <span>
            {compact ? meta.shortLabel : `${meta.label}`}
          </span>
        </span>
      </div>

      {showDescription && (
        <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          {getGeprekDescription(level, lineId, targetStationName)}
        </p>
      )}
    </div>
  );
}

const SCALE_OPTIONS: { id: GeprekScaleStyle; label: string }[] = [
  { id: 'flame', label: 'Api' },
  { id: 'chili', label: 'Cabai' },
  { id: 'bar', label: 'Bar' },
];

export function ScaleStyleSwitcher() {
  const { style, setStyle } = useScaleStyle();

  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-100 p-0.5 dark:bg-[#0D0F12]"
      role="group"
      aria-label="Pilih gaya indikator Geprek-ometer"
    >
      {SCALE_OPTIONS.map((opt) => {
        const active = style === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setStyle(opt.id)}
            className={`min-h-[28px] rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              active
                ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1E222A] dark:text-white'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface LineMarkerProps {
  lineId: LineId;
  showName?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function LineMarker({
  lineId,
  showName = false,
  size = 'md',
}: LineMarkerProps) {
  const line = KRL_LINES[lineId];
  const isTwoLetters = line.id.length > 1;

  const ringClass =
    size === 'sm'
      ? `h-5 w-5 border-[3px] ${isTwoLetters ? 'text-[7.5px] tracking-tighter' : 'text-[10px]'}`
      : size === 'lg'
        ? `h-9 w-9 border-[4.5px] ${isTwoLetters ? 'text-[11px] tracking-tighter' : 'text-sm'}`
        : `h-6 w-6 border-[3.5px] ${isTwoLetters ? 'text-[8.5px] tracking-tighter' : 'text-[11px]'}`;

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
      <span
        aria-label={line.name}
        title={line.name}
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white font-sans font-extrabold leading-none text-neutral-950 ${ringClass}`}
        style={{ borderColor: line.color }}
      >
        {line.id}
      </span>
      {showName && (
        <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
          {line.name}
        </span>
      )}
    </span>
  );
}
