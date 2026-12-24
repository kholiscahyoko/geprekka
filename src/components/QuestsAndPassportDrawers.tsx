import { useMemo, useState } from 'react';
import { Award, Check, Compass, Lock, Share2, Stamp } from 'lucide-react';
import { KRL_LINES, STATIONS } from '../data/krlData';
import { LineId } from '../types/krl';
import { BadgeCardRenderData } from '../utils/badgeCardCanvas';
import {
  ALL_LINE_IDS,
  BADGE_CATEGORY_LABELS,
  BadgeCategory,
  getStationsForLineFilter,
} from '../utils/gamificationCatalog';
import {
  ActiveQuestItem,
  PetLocalDatabase,
  claimQuestReward,
  computeProgression,
  getBadgeProgressList,
  getCurrentQuests,
  getPassportLineSummary,
} from '../utils/petRepository';

interface QuestsDrawerProps {
  db: PetLocalDatabase;
  onDbChange: (nextDb: PetLocalDatabase, message: string) => void;
}

function formatShortDateId(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function QuestRow({
  item,
  onClaim,
}: {
  item: ActiveQuestItem;
  onClaim: (claimKey: string) => void;
}) {
  const pct = Math.min(100, Math.round((item.progress / Math.max(1, item.target)) * 100));
  return (
    <div className="rounded-xl border border-neutral-200/90 bg-white p-2.5 dark:border-neutral-800 dark:bg-[#15181E]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
            {item.template.title}
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-neutral-500 dark:text-neutral-400">
            {item.template.description}
          </p>
        </div>

        {item.isClaimed ? (
          <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" />
            <span>Diklaim</span>
          </span>
        ) : item.isComplete ? (
          <button
            type="button"
            onClick={() => onClaim(item.claimKey)}
            className="inline-flex min-h-[32px] shrink-0 items-center justify-center rounded-lg bg-[#D92B2B] px-3 py-1 text-[11px] font-bold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C]"
          >
            Klaim
          </button>
        ) : (
          <span className="shrink-0 pt-0.5 font-mono text-[11px] font-semibold tabular-nums text-neutral-500 dark:text-neutral-400">
            {item.progress}/{item.target}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-center gap-2.5">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              item.isComplete || item.isClaimed ? 'bg-emerald-500' : 'bg-[#D92B2B]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-neutral-500 dark:text-neutral-400">
          +{item.template.rewardXp} XP · +{item.template.rewardJagung} Jgg
        </span>
      </div>
    </div>
  );
}

export function QuestsDrawer({ db, onDbChange }: QuestsDrawerProps) {
  const quests = useMemo(() => getCurrentQuests(db), [db]);

  const handleClaim = (claimKey: string) => {
    const res = claimQuestReward(claimKey);
    onDbChange(res.db, res.message);
  };

  return (
    <div className="mt-3 max-h-[340px] space-y-3.5 overflow-y-auto border-t border-neutral-100 pt-3 pr-1 dark:border-neutral-800">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-neutral-900 dark:text-neutral-100">
            Misi Harian
          </span>
          <span className="font-mono text-neutral-400 dark:text-neutral-500">
            Reset 00:00 WIB
          </span>
        </div>
        <div className="space-y-2">
          {quests.daily.map((q) => (
            <QuestRow key={q.claimKey} item={q} onClaim={handleClaim} />
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-neutral-900 dark:text-neutral-100">
            Misi Mingguan
          </span>
          <span className="font-mono text-neutral-400 dark:text-neutral-500">
            {quests.weekKey}
          </span>
        </div>
        <div className="space-y-2">
          {quests.weekly.map((q) => (
            <QuestRow key={q.claimKey} item={q} onClaim={handleClaim} />
          ))}
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
        Bonus santai tanpa penalti streak — klaim kapan saja sebelum berganti hari atau minggu.
      </p>
    </div>
  );
}

interface PassportDrawerProps {
  db: PetLocalDatabase;
  onOpenShareCard: (card: BadgeCardRenderData) => void;
}

const BADGE_CATEGORY_ORDER: BadgeCategory[] = [
  'milestone',
  'transit',
  'explorer',
  'habit',
];

export function PassportDrawer({ db, onOpenShareCard }: PassportDrawerProps) {
  const [subTab, setSubTab] = useState<'stations' | 'badges'>('stations');
  const [lineFilter, setLineFilter] = useState<LineId | 'ALL'>('ALL');

  const visitedMap = db.visited_stations ?? {};
  const lineSummaries = useMemo(() => getPassportLineSummary(db), [db]);
  const badges = useMemo(() => getBadgeProgressList(db), [db]);
  const progression = useMemo(
    () => computeProgression(db.user_pet.total_xp),
    [db.user_pet.total_xp]
  );

  const totalStations = STATIONS.length;
  const stampedCount = useMemo(
    () =>
      STATIONS.filter((s) => (visitedMap[s.code.toUpperCase()]?.visit_count ?? 0) > 0).length,
    [visitedMap]
  );
  const unlockedBadgesCount = badges.filter((b) => b.isUnlocked).length;

  const filteredStations = useMemo(
    () => getStationsForLineFilter(lineFilter),
    [lineFilter]
  );

  const openPassportShare = () => {
    onOpenShareCard({
      mode: 'passport',
      title: 'Paspor Stasiun KRL',
      subtitle: `${stampedCount} dari ${totalStations} stasiun Jabodetabek telah dicap di perjalanan Anda.`,
      stampCode: `${stampedCount}`,
      accentColor: '#D92B2B',
      earnedDateLabel: `Diperbarui ${formatShortDateId(new Date().toISOString())}`,
      level: progression.level,
      rankTitle: progression.rankTitle,
      stampedStations: stampedCount,
      totalStations,
      unlockedBadgesCount,
      totalBadgesCount: badges.length,
      weekdayStreak: db.user_pet.weekday_streak,
      lineBreakdown: lineSummaries.map((l) => ({
        lineId: l.lineId,
        visited: l.visited,
        total: l.total,
      })),
    });
  };

  return (
    <div className="mt-3 max-h-[380px] space-y-3 overflow-y-auto border-t border-neutral-100 pt-3 pr-1 dark:border-neutral-800">
      {/* Compact Passport Header + Share Action */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-neutral-50/80 px-3 py-2.5 dark:border-neutral-800 dark:bg-[#0D0F12]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-neutral-950 dark:text-white">
            <Compass className="h-3.5 w-3.5 shrink-0 text-[#D92B2B]" />
            <span>Paspor Stasiun</span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
            {stampedCount}/{totalStations} stasiun · {unlockedBadgesCount}/{badges.length} lencana
          </div>
        </div>
        <button
          type="button"
          onClick={openPassportShare}
          className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 whitespace-nowrap transition-colors hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#15181E] dark:text-neutral-200 dark:hover:border-white"
        >
          <Share2 className="h-3 w-3 shrink-0" />
          <span>Bagikan</span>
        </button>
      </div>

      {/* Sub-Tabs: Stasiun vs Lencana */}
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-0.5 dark:bg-[#0D0F12]">
        <button
          type="button"
          onClick={() => setSubTab('stations')}
          className={`inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-md text-[11px] font-semibold transition-colors ${
            subTab === 'stations'
              ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1D222B] dark:text-white'
              : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
          }`}
        >
          <Stamp className="h-3 w-3" />
          <span>Stasiun ({stampedCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('badges')}
          className={`inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-md text-[11px] font-semibold transition-colors ${
            subTab === 'badges'
              ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1D222B] dark:text-white'
              : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
          }`}
        >
          <Award className="h-3 w-3" />
          <span>Lencana ({unlockedBadgesCount})</span>
        </button>
      </div>

      {subTab === 'stations' ? (
        <div className="space-y-3">
          {/* Per-Line Completion Bars */}
          <div className="grid grid-cols-5 gap-1.5">
            {lineSummaries.map((item) => {
              const info = KRL_LINES[item.lineId];
              const isSelected = lineFilter === item.lineId;
              return (
                <button
                  key={item.lineId}
                  type="button"
                  onClick={() =>
                    setLineFilter((cur) => (cur === item.lineId ? 'ALL' : item.lineId))
                  }
                  className={`rounded-lg border px-1.5 py-1.5 text-center transition-colors ${
                    isSelected
                      ? 'border-neutral-900 bg-neutral-100 dark:border-white dark:bg-[#1D222B]'
                      : 'border-neutral-200/80 bg-white hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#15181E]'
                  }`}
                >
                  <div
                    className="font-mono text-[10px] font-extrabold"
                    style={{ color: info?.color }}
                  >
                    {item.lineId}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] font-semibold tabular-nums text-neutral-700 dark:text-neutral-300">
                    {item.visited}/{item.total}
                  </div>
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${item.percent}%`,
                        backgroundColor: info?.color ?? '#16A34A',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Line Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => setLineFilter('ALL')}
              className={`rounded-md px-2 py-0.5 font-semibold whitespace-nowrap transition-colors ${
                lineFilter === 'ALL'
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              Semua ({STATIONS.length})
            </button>
            {ALL_LINE_IDS.map((lid) => (
              <button
                key={lid}
                type="button"
                onClick={() => setLineFilter(lid)}
                className={`rounded-md px-2 py-0.5 font-semibold whitespace-nowrap transition-colors ${
                  lineFilter === lid
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {KRL_LINES[lid]?.shortName}
              </button>
            ))}
          </div>

          {/* Station Rubber-Stamp Grid */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {filteredStations.map((st) => {
              const stamp = visitedMap[st.code.toUpperCase()];
              const isVisited = Boolean(stamp && stamp.visit_count > 0);
              const primaryColor = KRL_LINES[st.lines[0]]?.color ?? '#16A34A';
              return (
                <div
                  key={st.id}
                  className={`rounded-lg border px-2 py-1.5 transition-colors ${
                    isVisited
                      ? 'border-neutral-300 bg-white dark:border-neutral-700 dark:bg-[#15181E]'
                      : 'border-neutral-100 bg-neutral-50/70 opacity-60 dark:border-neutral-800/70 dark:bg-[#0D0F12]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="font-mono text-[10px] font-extrabold"
                      style={{ color: isVisited ? primaryColor : undefined }}
                    >
                      {st.code}
                    </span>
                    {isVisited ? (
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {stamp!.visit_count}×
                      </span>
                    ) : (
                      <span className="text-[9px] text-neutral-400">Belum</span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                    {st.name}
                  </div>
                  {isVisited && stamp && (
                    <div className="text-[9px] text-neutral-400 dark:text-neutral-500">
                      {formatShortDateId(stamp.last_visited_at)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {BADGE_CATEGORY_ORDER.map((cat) => {
            const catItems = badges.filter((b) => b.badge.category === cat);
            if (catItems.length === 0) return null;
            return (
              <div key={cat} className="space-y-1.5">
                <div className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                  {BADGE_CATEGORY_LABELS[cat]}
                </div>
                <div className="space-y-1.5">
                  {catItems.map((item) => (
                    <div
                      key={item.badge.id}
                      className={`flex items-center justify-between gap-2.5 rounded-xl border p-2.5 ${
                        item.isUnlocked
                          ? 'border-neutral-300 bg-white dark:border-neutral-700 dark:bg-[#15181E]'
                          : 'border-neutral-200/70 bg-neutral-50/70 dark:border-neutral-800 dark:bg-[#0D0F12]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-extrabold ${
                            item.isUnlocked
                              ? 'text-white'
                              : 'border border-dashed border-neutral-300 text-neutral-400 dark:border-neutral-700'
                          }`}
                          style={
                            item.isUnlocked
                              ? { backgroundColor: item.badge.accentColor }
                              : undefined
                          }
                        >
                          {item.isUnlocked ? (
                            item.badge.stampCode
                          ) : (
                            <Lock className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-neutral-900 dark:text-neutral-100">
                            {item.badge.name}
                          </div>
                          <div className="text-[10px] leading-snug text-neutral-500 dark:text-neutral-400">
                            {item.isUnlocked
                              ? `${formatShortDateId(item.unlockedAt)} · +${item.badge.bonusXp} XP`
                              : `${item.badge.description} (${item.progress}/${item.target})`}
                          </div>
                        </div>
                      </div>

                      {item.isUnlocked ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenShareCard({
                              mode: 'badge',
                              title: item.badge.name,
                              subtitle: item.badge.description,
                              stampCode: item.badge.stampCode,
                              accentColor: item.badge.accentColor,
                              earnedDateLabel: `Diperoleh ${formatShortDateId(item.unlockedAt)}`,
                              level: progression.level,
                              rankTitle: progression.rankTitle,
                              stampedStations: stampedCount,
                              totalStations,
                              unlockedBadgesCount,
                              totalBadgesCount: badges.length,
                              weekdayStreak: db.user_pet.weekday_streak,
                            })
                          }
                          className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[10px] font-semibold text-neutral-800 whitespace-nowrap hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:border-white"
                        >
                          <Share2 className="h-3 w-3" />
                          <span>Bagikan</span>
                        </button>
                      ) : (
                        <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-neutral-400 dark:text-neutral-500">
                          {item.progress}/{item.target}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
