import chillImg from '../assets/images/mascot_chicken_chill_1797071657649.jpg';
import geprekImg from '../assets/images/mascot_chicken_geprek_1797071661083.jpg';
import rushImg from '../assets/images/mascot_chicken_rush_1797071658521.jpg';
import arrivedGateImg from '../assets/images/si_geprek_arrived_gate_1797078658471.jpg';
import commuteGripImg from '../assets/images/si_geprek_commute_grip_1797078658317.jpg';
import compassKpbImg from '../assets/images/si_geprek_compass_kpb_1797078680132.jpg';
import depotSleepImg from '../assets/images/si_geprek_depot_sleep_1797078680646.jpg';
import duriDashImg from '../assets/images/si_geprek_duri_dash_1797078706041.jpg';
import feedCornImg from '../assets/images/si_geprek_feed_corn_1797078707563.jpg';
import gorenganWaitImg from '../assets/images/si_geprek_gorengan_wait_1797078677578.jpg';
import lastTrainImg from '../assets/images/si_geprek_last_train_1797078680883.jpg';
import manggaraiImg from '../assets/images/si_geprek_manggarai_1797078658300.jpg';
import tanahAbangImg from '../assets/images/si_geprek_tanah_abang_1797078658638.jpg';
import type { PerchCosmeticSlug } from '../utils/petRepository';
import {
  ChestPropSlug,
  HeadCosmeticSlug,
  SiGeprekMicroReaction,
  SiGeprekSpriteState,
} from '../utils/petStateResolver';

export type SpriteRenderMode = 'illustrated' | 'vector4layer';

interface SiGeprekSpriteProps {
  state: SiGeprekSpriteState;
  headSlot: HeadCosmeticSlug;
  chestPropSlot: ChestPropSlug;
  perchSlot?: PerchCosmeticSlug;
  renderMode?: SpriteRenderMode;
  microReaction?: SiGeprekMicroReaction;
  pokeKey?: number;
  size?: number;
  onPoke?: () => void;
  className?: string;
}

const STATE_SPRITE_ART: Record<SiGeprekSpriteState, string> = {
  TRANSIT_01_MANGGARAI: manggaraiImg,
  TRANSIT_02_TANAH_ABANG: tanahAbangImg,
  TRANSIT_03_DURI: duriDashImg,
  TRANSIT_04_KAMPUNG_BANDAN: compassKpbImg,
  TRANSIT_05_ARRIVED: arrivedGateImg,
  STATUS_HURRY_UP: rushImg,
  STATUS_LONG_WAIT: gorenganWaitImg,
  STATUS_LAST_TRAIN: lastTrainImg,
  DENSITY_1_SEPI: gorenganWaitImg,
  DENSITY_2_LONGGAR: chillImg,
  DENSITY_3_SEDANG: commuteGripImg,
  DENSITY_4_PADAT: rushImg,
  DENSITY_5_GEPREK: geprekImg,
  PET_SLEEP_OFF_HOURS: depotSleepImg,
};

function getBodyAnimationClass(
  state: SiGeprekSpriteState,
  microReaction?: SiGeprekMicroReaction
): string {
  if (microReaction === 'PET_POKE_REACT') return 'geprek-anim-poke';
  if (microReaction === 'PET_FEED_JAGUNG') return 'geprek-anim-jump';

  switch (state) {
    case 'TRANSIT_01_MANGGARAI':
    case 'TRANSIT_03_DURI':
    case 'STATUS_HURRY_UP':
      return 'geprek-anim-sprint';
    case 'TRANSIT_02_TANAH_ABANG':
    case 'DENSITY_3_SEDANG':
      return 'geprek-anim-sway';
    case 'TRANSIT_05_ARRIVED':
      return 'geprek-anim-jump';
    case 'DENSITY_4_PADAT':
    case 'STATUS_LAST_TRAIN':
      return 'geprek-anim-jitter';
    case 'DENSITY_5_GEPREK':
      return 'geprek-anim-pancake';
    case 'PET_SLEEP_OFF_HOURS':
      return '';
    default:
      return 'geprek-anim-bob';
  }
}

/** Crisp 20x20 mini emblem for equipped Head_Slot cosmetic */
function MiniHeadEmblem({ slug }: { slug: HeadCosmeticSlug }) {
  if (slug === 'none') return null;
  return (
    <span
      title={
        slug === 'headband_manggarai'
          ? 'Ikat Kepala Manggarai'
          : slug === 'topi_proyek'
            ? 'Topi Proyek'
            : slug === 'helm_ojol'
              ? 'Helm Ojol'
              : 'Hoodie KRL'
      }
      className="flex h-6 w-6 items-center justify-center rounded-full border border-neutral-300/90 bg-white/95 shadow-xs dark:border-neutral-700 dark:bg-[#15181E]/95"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
        {slug === 'headband_manggarai' && (
          <g>
            <path d="M3 12 Q12 9 21 12 L20 15 Q12 12 4 15 Z" fill="#D92B2B" stroke="#18181B" strokeWidth="1.5" />
            <circle cx="12" cy="12" r="1.7" fill="#FFFFFF" />
          </g>
        )}
        {slug === 'topi_proyek' && (
          <g>
            <path d="M5 15 C5 8, 19 8, 19 15 Z" fill="#FACC15" stroke="#18181B" strokeWidth="1.6" />
            <path d="M3 15 L21 15" stroke="#18181B" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}
        {slug === 'helm_ojol' && (
          <g>
            <path d="M5 16 C5 7, 19 7, 19 16 L17 17 L16 14 Q12 12 8 14 L7 17 Z" fill="#16A34A" stroke="#18181B" strokeWidth="1.5" />
            <rect x="11" y="9" width="2" height="4" fill="#FFFFFF" />
          </g>
        )}
        {slug === 'hoodie' && (
          <path d="M5 18 C4 9, 8 5, 12 5 C16 5, 20 9, 19 18 C17 13, 15 10, 12 10 C9 10, 7 13, 5 18 Z" fill="#3F3F46" stroke="#18181B" strokeWidth="1.5" />
        )}
      </svg>
    </span>
  );
}

/** Crisp 20x20 mini emblem for equipped Chest_Prop_Slot cosmetic */
function MiniPropEmblem({ slug }: { slug: ChestPropSlug }) {
  return (
    <span
      title={
        slug === 'lanyard_kmt'
          ? 'Lanyard Kantor'
          : slug === 'tas_depan'
            ? 'Tas Taruh Depan'
            : slug === 'es_teh'
              ? 'Es Teh Plastik'
              : slug === 'gorengan'
                ? 'Kantong Gorengan'
                : 'Kartu KMT'
      }
      className="flex h-6 w-6 items-center justify-center rounded-full border border-neutral-300/90 bg-white/95 shadow-xs dark:border-neutral-700 dark:bg-[#15181E]/95"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
        {slug === 'lanyard_kmt' && (
          <g>
            <path d="M7 5 L12 10 L17 5" fill="none" stroke="#27272A" strokeWidth="1.6" strokeLinecap="round" />
            <rect x="8.5" y="10" width="7" height="9" rx="1.5" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.5" />
            <rect x="10" y="12" width="4" height="2" fill="#D92B2B" />
          </g>
        )}
        {slug === 'tas_depan' && (
          <g>
            <rect x="6" y="7" width="12" height="12" rx="3" fill="#3F3F46" stroke="#18181B" strokeWidth="1.5" />
            <line x1="9" y1="14" x2="15" y2="14" stroke="#D92B2B" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}
        {slug === 'es_teh' && (
          <g>
            <line x1="16" y1="4" x2="13" y2="10" stroke="#EF4444" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M7 9 L17 9 L18 18 C18 20, 6 20, 6 18 Z" fill="#D97706" stroke="#18181B" strokeWidth="1.5" />
          </g>
        )}
        {slug === 'gorengan' && (
          <g>
            <path d="M7 10 L17 10 L16 19 L8 19 Z" fill="#D6B88D" stroke="#18181B" strokeWidth="1.5" />
            <circle cx="10" cy="9" r="2.5" fill="#D97706" stroke="#18181B" strokeWidth="1.2" />
            <circle cx="14" cy="8.5" r="2.5" fill="#B45309" stroke="#18181B" strokeWidth="1.2" />
          </g>
        )}
        {slug === 'kmt_card' && (
          <g>
            <rect x="4" y="7" width="16" height="10" rx="2" fill="#D92B2B" stroke="#18181B" strokeWidth="1.5" />
            <rect x="6.5" y="10" width="3.5" height="2.5" rx="0.6" fill="#FACC15" />
            <line x1="12" y1="11.5" x2="17.5" y2="11.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </span>
  );
}

export function SiGeprekSprite({
  state,
  headSlot,
  chestPropSlot,
  perchSlot = 'peron_kuning',
  renderMode = 'illustrated',
  microReaction = null,
  pokeKey = 0,
  size = 132,
  onPoke,
  className = '',
}: SiGeprekSpriteProps) {
  const isSleeping = state === 'PET_SLEEP_OFF_HOURS';
  const isGeprek5 = state === 'DENSITY_5_GEPREK';
  const isSprinting =
    state === 'TRANSIT_01_MANGGARAI' ||
    state === 'TRANSIT_03_DURI' ||
    state === 'STATUS_HURRY_UP';
  const isHoldingStrap = state === 'DENSITY_3_SEDANG' || state === 'DENSITY_4_PADAT';
  const isSitting = state === 'STATUS_LONG_WAIT' || state === 'DENSITY_1_SEPI';
  const animClass = getBodyAnimationClass(state, microReaction);

  // State-forced overrides take priority for iconic transit cues, while respecting user cosmetics otherwise
  const effectiveHead: HeadCosmeticSlug =
    state === 'TRANSIT_01_MANGGARAI' ? 'headband_manggarai' : headSlot;
  const effectiveProp: ChestPropSlug =
    state === 'TRANSIT_05_ARRIVED'
      ? 'kmt_card'
      : state === 'STATUS_LONG_WAIT'
        ? 'gorengan'
        : state === 'DENSITY_1_SEPI' && chestPropSlot === 'lanyard_kmt'
          ? 'es_teh'
          : chestPropSlot;

  const isInteractive = Boolean(onPoke);

  const perchBorderClass =
    perchSlot === 'eskalator_mri'
      ? 'border-[#D92B2B]/50 ring-1 ring-[#D92B2B]/15'
      : perchSlot === 'dipo_krl'
        ? 'border-slate-400/70 dark:border-slate-600'
        : perchSlot === 'bangku_stasiun'
          ? 'border-emerald-400/60 dark:border-emerald-700/70'
          : 'border-neutral-200/90 dark:border-neutral-700/90';

  const illustratedSrc =
    microReaction === 'PET_FEED_JAGUNG' ? feedCornImg : STATE_SPRITE_ART[state];

  if (renderMode === 'illustrated') {
    return (
      <button
        type="button"
        onClick={onPoke}
        disabled={!isInteractive}
        aria-label="Sentuh Si Geprek untuk berinteraksi"
        style={{ width: size, height: size }}
        className={`group relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-[#F6F6F4] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D92B2B] dark:bg-[#F3F2EE] ${perchBorderClass} ${
          isInteractive ? 'cursor-pointer active:scale-[0.97]' : 'cursor-default'
        } ${className}`}
      >
        {/* Subtle Perch Floor Accent */}
        {perchSlot === 'peron_kuning' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2 bottom-1 left-2 z-10 h-1 rounded-full bg-amber-400/80"
          />
        )}

        {/* Animated Illustrated Sprite */}
        <div
          key={`${state}-${microReaction ?? 'idle'}-${pokeKey}`}
          className={`flex h-full w-full items-center justify-center ${animClass}`}
        >
          <img
            src={illustratedSrc}
            alt={`Si Geprek dalam kondisi ${state}`}
            draggable={false}
            className="h-full w-full object-cover"
          />
        </div>

        {/* Poke Squash Impact Lines FX */}
        {microReaction === 'PET_POKE_REACT' && (
          <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          >
            <g stroke="#D92B2B" strokeWidth="3" strokeLinecap="round">
              <line x1="16" y1="18" x2="25" y2="26" />
              <line x1="84" y1="18" x2="75" y2="26" />
              <line x1="12" y1="48" x2="21" y2="48" />
              <line x1="88" y1="48" x2="79" y2="48" />
            </g>
          </svg>
        )}

        {/* Equipped Gear Pins (shown at full Dock size >= 96px so equipped Toko cosmetics stay visible) */}
        {size >= 96 && !isSleeping && (
          <div className="pointer-events-none absolute top-1.5 right-1.5 z-20 flex flex-col gap-1">
            {effectiveHead !== 'none' && <MiniHeadEmblem slug={effectiveHead} />}
            <MiniPropEmblem slug={effectiveProp} />
          </div>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onPoke}
      disabled={!isInteractive}
      aria-label="Sentuh Si Geprek untuk berinteraksi"
      style={{ width: size, height: size }}
      className={`group relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-[#F6F6F4] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D92B2B] dark:bg-[#1B1F27] ${perchBorderClass} ${
        isInteractive ? 'cursor-pointer active:scale-[0.98]' : 'cursor-default'
      } ${className}`}
    >
      <svg
        viewBox="0 0 140 140"
        className="h-full w-full"
        role="img"
        aria-label={`Si Geprek dalam kondisi ${state}`}
      >
        {/* Subtle ground shadow */}
        <ellipse
          cx="70"
          cy="119"
          rx={isGeprek5 ? 26 : isSleeping ? 36 : 30}
          ry="5.5"
          fill="currentColor"
          className="text-neutral-900/10 dark:text-black/35"
        />

        {/* ============================================================
            CONTEXT ENVIRONMENT PROPS (Behind Character)
           ============================================================ */}
        {state === 'TRANSIT_01_MANGGARAI' && (
          <g opacity="0.9">
            <path
              d="M16 120 L38 120 L38 106 L58 106 L58 92 L124 92"
              fill="none"
              stroke="#9CA3AF"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="111" r="6" fill="#E5E7EB" />
            <circle cx="33" cy="114" r="4.5" fill="#D1D5DB" />
            <circle cx="17" cy="115" r="3.5" fill="#E5E7EB" />
          </g>
        )}

        {state === 'TRANSIT_02_TANAH_ABANG' && (
          <g>
            <line
              x1="12"
              y1="117"
              x2="128"
              y2="117"
              stroke="#71717A"
              strokeWidth="2.2"
              strokeDasharray="4 3"
            />
            <rect
              x="8"
              y="84"
              width="24"
              height="31"
              rx="8"
              fill="#D6B88D"
              stroke="#18181B"
              strokeWidth="2"
            />
            <line x1="12" y1="95" x2="28" y2="95" stroke="#854D0E" strokeWidth="1.5" />
            <rect
              x="108"
              y="88"
              width="24"
              height="27"
              rx="8"
              fill="#C7A87C"
              stroke="#18181B"
              strokeWidth="2"
            />
            <line x1="112" y1="98" x2="128" y2="98" stroke="#854D0E" strokeWidth="1.5" />
          </g>
        )}

        {state === 'TRANSIT_03_DURI' && (
          <g>
            <path
              d="M16 112 L26 106 L16 100"
              fill="none"
              stroke="#D97706"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="114" cy="36" r="11" fill="#FEF3C7" stroke="#18181B" strokeWidth="2" />
            <line x1="114" y1="36" x2="114" y2="30" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
            <line x1="114" y1="36" x2="120" y2="36" stroke="#D92B2B" strokeWidth="2" strokeLinecap="round" />
            <rect x="111" y="22" width="6" height="3.5" rx="1" fill="#F59E0B" stroke="#18181B" strokeWidth="1.4" />
          </g>
        )}

        {state === 'TRANSIT_04_KAMPUNG_BANDAN' && (
          <g>
            <rect x="10" y="18" width="38" height="22" rx="5" fill="#18181B" />
            <path d="M18 26 L23 22 L28 26 M23 22 L23 32" stroke="#FACC15" strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M32 30 L37 34 L42 30 M37 24 L37 34" stroke="#60A5FA" strokeWidth="2" fill="none" strokeLinecap="round" />
            <circle cx="112" cy="34" r="12" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
            <g className="geprek-anim-compass">
              <polygon points="112,24 115,34 112,32 109,34" fill="#D92B2B" />
              <polygon points="112,44 115,34 112,36 109,34" fill="#3F3F46" />
            </g>
          </g>
        )}

        {state === 'TRANSIT_05_ARRIVED' && (
          <g>
            <rect x="102" y="70" width="24" height="48" rx="4" fill="#27272A" stroke="#18181B" strokeWidth="2" />
            <circle cx="114" cy="82" r="6" fill="#22C55E" opacity="0.28" />
            <circle cx="114" cy="82" r="3.5" fill="#22C55E" />
            <path d="M108 98 L120 98" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M26 30 L28 24 L30 30 L36 32 L30 34 L28 40 L26 34 L20 32 Z" fill="#F59E0B" />
          </g>
        )}

        {state === 'STATUS_LONG_WAIT' && (
          <g>
            <rect x="8" y="116" width="124" height="6" rx="3" fill="#FACC15" stroke="#A16207" strokeWidth="1.2" />
          </g>
        )}

        {state === 'DENSITY_1_SEPI' && (
          <g>
            <rect x="18" y="96" width="104" height="10" rx="4" fill="#D4D4D8" stroke="#52525B" strokeWidth="1.8" />
            <line x1="28" y1="106" x2="28" y2="119" stroke="#52525B" strokeWidth="3" strokeLinecap="round" />
            <line x1="112" y1="106" x2="112" y2="119" stroke="#52525B" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}

        {isHoldingStrap && (
          <g>
            <line x1="10" y1="15" x2="130" y2="15" stroke="#71717A" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="36" y1="15" x2="36" y2="33" stroke="#27272A" strokeWidth="2.5" />
            <polygon
              points="36,32 28,45 44,45"
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
          </g>
        )}

        {state === 'STATUS_LAST_TRAIN' && (
          <g>
            <circle cx="112" cy="76" r="16" fill="#FDE68A" opacity="0.45" />
            <rect x="106" y="68" width="12" height="16" rx="3" fill="#F59E0B" stroke="#18181B" strokeWidth="1.8" />
            <line x1="112" y1="62" x2="112" y2="68" stroke="#18181B" strokeWidth="2" />
          </g>
        )}

        {isGeprek5 && (
          <g>
            <rect x="12" y="20" width="24" height="98" rx="4" fill="#CBD5E1" stroke="#334155" strokeWidth="2" opacity="0.85" />
            <rect x="104" y="20" width="24" height="98" rx="4" fill="#CBD5E1" stroke="#334155" strokeWidth="2" opacity="0.85" />
            <line x1="20" y1="32" x2="28" y2="44" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
            <line x1="112" y1="32" x2="120" y2="44" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          </g>
        )}

        {isSleeping && (
          <g>
            <path
              d="M14 58 L70 24 L126 58"
              fill="none"
              stroke="#52525B"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x="22" y="58" width="96" height="58" rx="6" fill="#E4E4E7" opacity="0.35" />
            <g className="geprek-anim-float">
              <text x="96" y="46" fontSize="13" fontWeight="800" fill="#64748B" fontFamily="monospace">
                Z
              </text>
              <text x="107" y="36" fontSize="10" fontWeight="700" fill="#94A3B8" fontFamily="monospace">
                z
              </text>
            </g>
          </g>
        )}

        {/* ============================================================
            ANIMATED CHARACTER CONTAINER (4 INDEPENDENT LAYERS)
           ============================================================ */}
        <g key={`${state}-${microReaction ?? 'idle'}-${pokeKey}`} className={animClass}>
          {/* LAYER 1: Base_Body */}
          <g data-layer="Base_Body">
            {isSleeping ? (
              <g>
                <ellipse
                  cx="70"
                  cy="95"
                  rx="33"
                  ry="22"
                  fill="#FFFDF7"
                  stroke="#18181B"
                  strokeWidth="2.8"
                />
                <path
                  d="M100 88 C110 82, 112 96, 102 99"
                  fill="#FFFDF7"
                  stroke="#18181B"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
                <path
                  d="M64 90 C78 88, 86 98, 76 108 C67 110, 58 104, 60 96"
                  fill="#FBF7EC"
                  stroke="#18181B"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M44 77 C42 69, 49 67, 52 72 C55 67, 62 70, 59 77 Z"
                  fill="#D92B2B"
                  stroke="#18181B"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              </g>
            ) : (
              <g>
                {!isSitting ? (
                  <g stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M58 106 L58 116 M52 117 L58 116 L63 118" fill="none" stroke="#EA580C" strokeWidth="3" />
                    {state === 'STATUS_HURRY_UP' ? (
                      <g>
                        <path d="M82 104 L88 113" fill="none" stroke="#EA580C" strokeWidth="3" />
                        <rect x="85" y="110" width="12" height="6" rx="3" fill="#D92B2B" stroke="#18181B" strokeWidth="1.8" />
                      </g>
                    ) : (
                      <path d="M82 106 L82 116 M77 118 L82 116 L88 117" fill="none" stroke="#EA580C" strokeWidth="3" />
                    )}
                  </g>
                ) : (
                  <g stroke="#EA580C" strokeWidth="3" strokeLinecap="round">
                    <path d="M55 107 L49 112" />
                    <path d="M85 107 L91 112" />
                  </g>
                )}

                <path
                  d="M96 86 C108 78, 111 88, 102 94 C109 94, 108 102, 95 100"
                  fill="#FFFDF7"
                  stroke="#18181B"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />

                <path
                  d="M70 38 C50 38, 37 56, 37 78 C37 99, 51 110, 70 110 C89 110, 103 99, 103 78 C103 56, 90 38, 70 38 Z"
                  fill="#FFFDF7"
                  stroke="#18181B"
                  strokeWidth="2.8"
                />

                {effectiveHead !== 'topi_proyek' && effectiveHead !== 'helm_ojol' && (
                  <path
                    d="M57 40 C55 29, 64 25, 68 33 C72 24, 82 28, 79 37 C84 34, 88 40, 82 44 C74 41, 64 41, 57 40 Z"
                    fill="#D92B2B"
                    stroke="#18181B"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                )}

                {isHoldingStrap ? (
                  <path
                    d="M44 68 C33 58, 30 48, 36 44 C41 44, 44 53, 47 61"
                    fill="#FFFDF7"
                    stroke="#18181B"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : isSprinting ? (
                  <path
                    d="M43 72 C29 66, 26 78, 38 84"
                    fill="#FFFDF7"
                    stroke="#18181B"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M43 71 C33 77, 34 92, 46 92"
                    fill="#FFFDF7"
                    stroke="#18181B"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                )}

                {state === 'TRANSIT_02_TANAH_ABANG' ? (
                  <path
                    d="M97 72 C110 66, 113 76, 100 83"
                    fill="#FFFDF7"
                    stroke="#18181B"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M96 72 C105 79, 103 93, 91 92"
                    fill="#FFFDF7"
                    stroke="#18181B"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                )}
              </g>
            )}
          </g>

          {/* LAYER 2: Face_Expression */}
          <g data-layer="Face_Expression">
            {isSleeping ? (
              <g>
                <path d="M47 91 Q52 95 57 91" fill="none" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
                <polygon points="41,94 47,91 47,97" fill="#F59E0B" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
              </g>
            ) : (
              <g>
                <ellipse cx="52" cy="67" rx="4.5" ry="2.4" fill="#FCA5A5" opacity="0.7" />
                <ellipse cx="88" cy="67" rx="4.5" ry="2.4" fill="#FCA5A5" opacity="0.7" />

                {microReaction === 'PET_POKE_REACT' ? (
                  <g stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" fill="none">
                    <path d="M53 58 L60 61 L53 64" />
                    <path d="M87 58 L80 61 L87 64" />
                  </g>
                ) : isGeprek5 ? (
                  <g>
                    <circle cx="57" cy="60" r="6" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
                    <circle cx="58" cy="60" r="2.2" fill="#18181B" />
                    <circle cx="83" cy="60" r="6" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
                    <path
                      d="M83 60 m-2.5 0 a2.5 2.5 0 1 0 5 0 a3.8 3.8 0 1 0 -6.5 -1"
                      fill="none"
                      stroke="#18181B"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </g>
                ) : state === 'TRANSIT_04_KAMPUNG_BANDAN' ? (
                  <g>
                    <circle cx="57" cy="60" r="4.5" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
                    <circle cx="58.5" cy="59" r="1.8" fill="#18181B" />
                    <circle cx="83" cy="60" r="4.5" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
                    <circle cx="81.5" cy="61" r="1.8" fill="#18181B" />
                  </g>
                ) : microReaction === 'PET_FEED_JAGUNG' || state === 'TRANSIT_05_ARRIVED' ? (
                  <g stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" fill="none">
                    <path d="M53 61 Q57 55 61 61" />
                    <path d="M79 61 Q83 55 87 61" />
                  </g>
                ) : (
                  <g>
                    <circle cx="57" cy="60" r="3.4" fill="#18181B" />
                    <circle cx="83" cy="60" r="3.4" fill="#18181B" />
                    <circle cx="58" cy="59" r="1.1" fill="#FFFFFF" />
                    <circle cx="84" cy="59" r="1.1" fill="#FFFFFF" />
                    {(isSprinting || state === 'DENSITY_4_PADAT' || state === 'TRANSIT_02_TANAH_ABANG') && (
                      <g stroke="#18181B" strokeWidth="2.2" strokeLinecap="round">
                        <line x1="52" y1="53" x2="62" y2="56" />
                        <line x1="88" y1="53" x2="78" y2="56" />
                      </g>
                    )}
                  </g>
                )}

                <path
                  d="M66 71 C64 78, 70 80, 70 74 C70 80, 76 78, 74 71 Z"
                  fill="#D92B2B"
                  stroke="#18181B"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />

                <path
                  d="M62 66 Q70 60 78 66 Q70 73 62 66 Z"
                  fill="#F59E0B"
                  stroke="#18181B"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />

                {(state === 'DENSITY_4_PADAT' ||
                  state === 'STATUS_HURRY_UP' ||
                  state === 'STATUS_LAST_TRAIN' ||
                  state === 'TRANSIT_01_MANGGARAI' ||
                  state === 'TRANSIT_02_TANAH_ABANG') && (
                  <path
                    d="M93 48 C96 53, 96 57, 93 57 C90 57, 90 53, 93 48 Z"
                    fill="#38BDF8"
                    stroke="#0284C7"
                    strokeWidth="1.4"
                  />
                )}

                {isGeprek5 && (
                  <g className="geprek-anim-float">
                    <path
                      d="M90 36 C90 28, 100 28, 100 36 L100 43 L97 41 L95 43 L93 41 L90 43 Z"
                      fill="#FFFFFF"
                      stroke="#94A3B8"
                      strokeWidth="1.5"
                      opacity="0.9"
                    />
                    <circle cx="93.5" cy="34.5" r="1" fill="#64748B" />
                    <circle cx="96.5" cy="34.5" r="1" fill="#64748B" />
                    <path
                      d="M39 31 C42 25, 49 25, 48 31 C47 36, 42 39, 37 38 C39 36, 38 33, 39 31 Z"
                      fill="#DC2626"
                      stroke="#7F1D1D"
                      strokeWidth="1.3"
                    />
                  </g>
                )}

                {microReaction === 'PET_FEED_JAGUNG' && (
                  <g className="geprek-anim-float">
                    <path
                      d="M70 30 C70 25, 76 23, 78 28 C80 23, 86 25, 86 30 C86 36, 78 40, 78 42 C78 40, 70 36, 70 30 Z"
                      fill="#EF4444"
                      stroke="#991B1B"
                      strokeWidth="1.4"
                    />
                    <circle cx="52" cy="32" r="3" fill="#FACC15" stroke="#A16207" strokeWidth="1.2" />
                    <circle cx="59" cy="27" r="2.5" fill="#FDE047" stroke="#A16207" strokeWidth="1.1" />
                  </g>
                )}
              </g>
            )}
          </g>

          {/* LAYER 3: Head_Slot */}
          {!isSleeping && (
            <g data-layer="Head_Slot">
              {effectiveHead === 'headband_manggarai' && (
                <g>
                  <path
                    d="M44 50 Q70 43 96 50 L94 56 Q70 50 46 56 Z"
                    fill="#D92B2B"
                    stroke="#18181B"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M95 51 L111 45 L108 53 Z"
                    fill="#D92B2B"
                    stroke="#18181B"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M94 54 L109 56 L104 62 Z"
                    fill="#B91C1C"
                    stroke="#18181B"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <circle cx="70" cy="50" r="2.6" fill="#FFFFFF" />
                </g>
              )}

              {effectiveHead === 'topi_proyek' && (
                <g>
                  <path
                    d="M45 48 C46 31, 94 31, 95 48 Z"
                    fill="#FACC15"
                    stroke="#18181B"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                  <path d="M66 34 L74 34 L75 46 L65 46 Z" fill="#EAB308" stroke="#18181B" strokeWidth="1.6" />
                  <path d="M40 48 Q70 44 100 48 L98 52 Q70 49 42 52 Z" fill="#FDE047" stroke="#18181B" strokeWidth="2" />
                </g>
              )}

              {effectiveHead === 'helm_ojol' && (
                <g>
                  <path
                    d="M43 52 C43 29, 97 29, 97 52 L93 58 L91 49 Q70 44 49 49 L47 58 Z"
                    fill="#16A34A"
                    stroke="#18181B"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                  <path d="M67 33 L73 33 L73 45 L67 45 Z" fill="#FFFFFF" />
                  <path
                    d="M48 48 Q70 43 92 48 L90 54 Q70 50 50 54 Z"
                    fill="#1E293B"
                    opacity="0.72"
                    stroke="#18181B"
                    strokeWidth="1.6"
                  />
                </g>
              )}

              {effectiveHead === 'hoodie' && (
                <g>
                  <path
                    d="M40 72 C34 45, 50 30, 70 30 C90 30, 106 45, 100 72 C96 54, 86 43, 70 43 C54 43, 44 54, 40 72 Z"
                    fill="#3F3F46"
                    stroke="#18181B"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                  <line x1="60" y1="76" x2="60" y2="87" stroke="#E4E4E7" strokeWidth="2" strokeLinecap="round" />
                  <line x1="80" y1="76" x2="80" y2="87" stroke="#E4E4E7" strokeWidth="2" strokeLinecap="round" />
                </g>
              )}
            </g>
          )}

          {/* LAYER 4: Chest_Prop_Slot */}
          {!isSleeping && (
            <g data-layer="Chest_Prop_Slot">
              {effectiveProp === 'lanyard_kmt' && (
                <g>
                  <path
                    d="M54 74 L70 88 L86 74"
                    fill="none"
                    stroke="#27272A"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect
                    x="63"
                    y="87"
                    width="14"
                    height="17"
                    rx="2.5"
                    fill="#FFFFFF"
                    stroke="#18181B"
                    strokeWidth="1.8"
                  />
                  <rect x="66" y="90" width="8" height="4" rx="1" fill="#D92B2B" />
                  <line x1="66" y1="98" x2="74" y2="98" stroke="#71717A" strokeWidth="1.6" />
                </g>
              )}

              {effectiveProp === 'tas_depan' && (
                <g>
                  <rect
                    x="53"
                    y="77"
                    width="34"
                    height="29"
                    rx="8"
                    fill="#3F3F46"
                    stroke="#18181B"
                    strokeWidth="2.2"
                  />
                  <rect
                    x="59"
                    y="90"
                    width="22"
                    height="11"
                    rx="4"
                    fill="#52525B"
                    stroke="#18181B"
                    strokeWidth="1.6"
                  />
                  <line x1="63" y1="94" x2="77" y2="94" stroke="#D92B2B" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M56 79 L50 71 M84 79 L90 71" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
                </g>
              )}

              {effectiveProp === 'es_teh' && (
                <g>
                  <line x1="87" y1="68" x2="80" y2="85" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" />
                  <path
                    d="M72 82 L88 82 L90 101 C90 105, 70 105, 70 101 Z"
                    fill="#D97706"
                    fillOpacity="0.82"
                    stroke="#18181B"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <rect x="75" y="86" width="5" height="5" rx="1" fill="#FEF3C7" opacity="0.8" />
                  <rect x="81" y="90" width="4.5" height="4.5" rx="1" fill="#FEF3C7" opacity="0.8" />
                  <line x1="72" y1="82" x2="88" y2="82" stroke="#DC2626" strokeWidth="2.2" />
                </g>
              )}

              {effectiveProp === 'gorengan' && (
                <g>
                  <path
                    d="M58 84 L82 84 L80 105 L60 105 Z"
                    fill="#D6B88D"
                    stroke="#18181B"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <circle cx="66" cy="82" r="5" fill="#D97706" stroke="#18181B" strokeWidth="1.6" />
                  <circle cx="74" cy="81" r="5" fill="#B45309" stroke="#18181B" strokeWidth="1.6" />
                </g>
              )}

              {effectiveProp === 'kmt_card' && (
                <g>
                  <rect
                    x="77"
                    y="80"
                    width="24"
                    height="16"
                    rx="3"
                    fill="#D92B2B"
                    stroke="#18181B"
                    strokeWidth="2"
                  />
                  <rect x="81" y="84" width="6" height="4" rx="1" fill="#FACC15" />
                  <line x1="90" y1="86" x2="97" y2="86" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1="81" y1="92" x2="95" y2="92" stroke="#FCA5A5" strokeWidth="1.4" strokeLinecap="round" />
                </g>
              )}
            </g>
          )}
        </g>
      </svg>
    </button>
  );
}
