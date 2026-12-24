import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Info,
  RefreshCw,
  Route,
  Users,
  WifiOff,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

type CommuterPostCategory = 'gangguan' | 'rekayasa' | 'padat' | 'info';

interface CommuterLinePost {
  id: string;
  text: string;
  publishedLabel: string;
  publishedAtIso?: string;
  category: CommuterPostCategory;
  lineTag?: string;
  url: string;
}

interface CommuterLineSource {
  title: string;
  url: string;
}

interface CommuterLineFeedResponse {
  mode: 'x_api_v2' | 'x_public_index';
  handle: '@CommuterLine';
  fetchedAt: string;
  summary?: string;
  posts: CommuterLinePost[];
  sources: CommuterLineSource[];
}

const STORAGE_KEY = 'geprekka_commuterline_feed_v1';
const PROFILE_URL = 'https://x.com/CommuterLine';
const CLIENT_STALE_MS = 5 * 60 * 1000;

function safeExternalUrl(raw?: string): string {
  if (!raw) return PROFILE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fallback to official profile
  }
  return PROFILE_URL;
}

function loadCachedFeed(): CommuterLineFeedResponse | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CommuterLineFeedResponse;
    if (parsed && Array.isArray(parsed.posts) && typeof parsed.fetchedAt === 'string') {
      return parsed;
    }
  } catch {
    // Ignore invalid storage
  }
  return null;
}

function saveCachedFeed(data: CommuterLineFeedResponse): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function formatFetchedTimeWib(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(d) + ' WIB'
    );
  } catch {
    return '';
  }
}

function getCategoryMeta(category: CommuterPostCategory) {
  switch (category) {
    case 'gangguan':
      return {
        label: 'Gangguan',
        icon: AlertTriangle,
        textClass: 'text-[#D92B2B]',
      };
    case 'rekayasa':
      return {
        label: 'Rekayasa',
        icon: Route,
        textClass: 'text-amber-700 dark:text-amber-400',
      };
    case 'padat':
      return {
        label: 'Kepadatan',
        icon: Users,
        textClass: 'text-orange-700 dark:text-orange-400',
      };
    default:
      return {
        label: 'Info Layanan',
        icon: Info,
        textClass: 'text-emerald-700 dark:text-emerald-400',
      };
  }
}

export function CommuterLineFeedCard() {
  const isOnline = useOnlineStatus();
  const [feed, setFeed] = useState<CommuterLineFeedResponse | null>(() => loadCachedFeed());
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<boolean>(false);

  const fetchUpdates = useCallback(async (force = false) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg(null);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const url = force ? '/api/commuterline/updates?force=1' : '/api/commuterline/updates';
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as CommuterLineFeedResponse;
      if (data && Array.isArray(data.posts)) {
        setFeed(data);
        saveCachedFeed(data);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat info terbaru @CommuterLine.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const cached = loadCachedFeed();
    const isFresh =
      cached &&
      Date.now() - Date.parse(cached.fetchedAt) < CLIENT_STALE_MS &&
      cached.posts.length > 0;
    if (!isFresh && isOnline) {
      void fetchUpdates(false);
    }
  }, [isOnline, fetchUpdates]);

  const visiblePosts = feed
    ? expanded
      ? feed.posts
      : feed.posts.slice(0, 3)
    : [];
  const fetchedLabel = feed ? formatFetchedTimeWib(feed.fetchedAt) : '';

  return (
    <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#15181E]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-neutral-950 text-[11px] font-black text-white dark:bg-white dark:text-neutral-950"
            >
              𝕏
            </span>
            <h2 className="truncate text-sm font-bold text-neutral-950 dark:text-white">
              Info @CommuterLine
            </h2>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-neutral-500 dark:text-neutral-400">
            {!isOnline
              ? 'Arsip offline · KAI Commuter'
              : feed?.mode === 'x_api_v2'
                ? `Feed resmi X${fetchedLabel ? ` · ${fetchedLabel}` : ''}`
                : fetchedLabel
                  ? `Postingan resmi X · ${fetchedLabel}`
                  : 'Postingan resmi KAI Commuter'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={loading || !isOnline}
            onClick={() => void fetchUpdates(true)}
            aria-label="Muat ulang info @CommuterLine"
            title={isOnline ? 'Perbarui info @CommuterLine' : 'Sedang offline'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-600 transition-colors hover:border-neutral-400 hover:text-neutral-950 disabled:opacity-45 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-300 dark:hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <a
            href={PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 text-[11px] font-semibold text-neutral-700 whitespace-nowrap transition-colors hover:border-neutral-900 hover:text-neutral-950 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:border-white"
          >
            <span>Buka X</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Body */}
      {loading && !feed ? (
        <div className="space-y-3 px-5 py-4" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="space-y-1.5 animate-pulse">
              <div className="h-3 w-28 rounded bg-neutral-200 dark:bg-neutral-800" />
              <div className="h-3.5 w-full rounded bg-neutral-100 dark:bg-neutral-800/70" />
              <div className="h-3.5 w-4/5 rounded bg-neutral-100 dark:bg-neutral-800/70" />
            </div>
          ))}
        </div>
      ) : feed && feed.posts.length > 0 ? (
        <div>
          {feed.summary && (
            <div className="border-b border-neutral-100 bg-neutral-50/80 px-5 py-2.5 text-xs leading-relaxed text-neutral-700 dark:border-neutral-800/80 dark:bg-[#101318] dark:text-neutral-300">
              {feed.summary}
            </div>
          )}

          {!isOnline && (
            <div className="flex items-center gap-1.5 border-b border-amber-200/70 bg-amber-50/70 px-5 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/25 dark:text-amber-200">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>Offline · menampilkan info terakhir yang tersimpan</span>
            </div>
          )}

          {errorMsg && (
            <div className="border-b border-red-200/70 bg-red-50/70 px-5 py-2 text-[11px] font-medium text-red-800 dark:border-red-900/40 dark:bg-red-950/25 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
            {visiblePosts.map((post) => {
              const cat = getCategoryMeta(post.category);
              const CatIcon = cat.icon;
              return (
                <article key={post.id} className="space-y-1.5 px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex min-w-0 items-center gap-1.5 font-semibold">
                      <CatIcon className={`h-3.5 w-3.5 shrink-0 ${cat.textClass}`} />
                      <span className={cat.textClass}>{cat.label}</span>
                      {post.lineTag && (
                        <>
                          <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
                            ·
                          </span>
                          <span className="truncate text-neutral-600 dark:text-neutral-300">
                            Lintas {post.lineTag}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-neutral-500 dark:text-neutral-400">
                      {post.publishedLabel}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                    {post.text}
                  </p>

                  <div className="pt-0.5">
                    <a
                      href={safeExternalUrl(post.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 transition-colors hover:text-[#D92B2B] dark:text-neutral-400 dark:hover:text-[#D92B2B]"
                    >
                      <span>Lihat postingan</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>

          {feed.posts.length > 3 && (
            <div className="border-t border-neutral-100 px-5 py-2 dark:border-neutral-800/80">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="flex min-h-[34px] w-full items-center justify-center gap-1 text-xs font-semibold text-neutral-600 transition-colors hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
              >
                {expanded ? (
                  <>
                    <span>Tampilkan lebih ringkas</span>
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    <span>Lihat semua ({feed.posts.length} info)</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}

          {feed.sources.length > 0 && (
            <div className="border-t border-neutral-100 bg-neutral-50/60 px-5 py-2.5 dark:border-neutral-800/80 dark:bg-[#101318]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-neutral-500 dark:text-neutral-400">
                <span className="font-semibold">Sumber:</span>
                {feed.sources.slice(0, 3).map((src) => (
                  <a
                    key={src.url}
                    href={safeExternalUrl(src.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate max-w-[160px] underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 dark:decoration-neutral-700 dark:hover:text-white"
                  >
                    {src.title}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 px-5 py-5 text-center">
          <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
            {!isOnline
              ? 'Sedang offline dan belum ada arsip info @CommuterLine tersimpan.'
              : errorMsg || 'Belum ada pengumuman terbaru yang termuat.'}
          </p>
          <div className="flex items-center justify-center gap-2">
            {isOnline && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void fetchUpdates(true)}
                className="min-h-[36px] rounded-xl bg-neutral-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
              >
                Coba Muat Lagi
              </button>
            )}
            <a
              href={PROFILE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
            >
              <span>Buka @CommuterLine</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
