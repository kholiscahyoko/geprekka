import { KRL_LINES } from '../data/krlData';
import { LineId } from '../types/krl';

export interface BadgeCardRenderData {
  mode: 'badge' | 'passport';
  title: string;
  subtitle: string;
  stampCode: string;
  accentColor: string;
  earnedDateLabel: string;
  level: number;
  rankTitle: string;
  stampedStations: number;
  totalStations: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  weekdayStreak: number;
  lineBreakdown?: { lineId: LineId; visited: number; total: number }[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Render a crisp 1080x1080 PNG railway-passport share card on a local HTML5 canvas */
export function renderBadgeCardCanvas(data: BadgeCardRenderData): HTMLCanvasElement {
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Outer warm-neutral stationery backdrop
  ctx.fillStyle = '#F3F4F6';
  ctx.fillRect(0, 0, size, size);

  // Subtle top KRL color stripe ribbon
  const stripeColors = ['#D92B2B', '#2563EB', '#16A34A', '#92400E', '#DB2777'];
  const stripeW = size / stripeColors.length;
  stripeColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(i * stripeW, 0, stripeW + 1, 18);
  });

  // Main Passport / Ticket Card Surface
  const cardX = 76;
  const cardY = 82;
  const cardW = size - cardX * 2;
  const cardH = size - 164;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.stroke();

  // Header row inside card
  ctx.fillStyle = '#D92B2B';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('geprekka', cardX + 56, cardY + 76);

  ctx.fillStyle = '#6B7280';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    data.mode === 'passport' ? 'PASPOR STASIUN KRL' : 'LENCANA KOMUTER',
    cardX + cardW - 56,
    cardY + 73
  );

  // Subtle dashed ticket divider
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 48, cardY + 114);
  ctx.lineTo(cardX + cardW - 48, cardY + 114);
  ctx.stroke();
  ctx.restore();

  // Center circular rubber-stamp emblem
  const cx = size / 2;
  const cy = cardY + 305;

  // Outer dashed stamp ring
  ctx.save();
  ctx.strokeStyle = data.accentColor;
  ctx.lineWidth = 5;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, 134, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Inner filled stamp circle
  ctx.fillStyle = data.accentColor;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.fill();

  // Inner crisp white hairline ring
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.stroke();

  // Stamp code text
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const codeSize = data.stampCode.length > 2 ? 56 : 74;
  ctx.font = `800 ${codeSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillText(data.stampCode, cx, cy + 2);

  // Title & subtitle
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#111827';
  ctx.font = '800 50px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(data.title, cx, cardY + 510);

  ctx.fillStyle = '#4B5563';
  ctx.font = '500 28px "Plus Jakarta Sans", system-ui, sans-serif';
  const subtitleLines = wrapText(ctx, data.subtitle, cardW - 140);
  subtitleLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, cx, cardY + 560 + idx * 38);
  });

  // Unlock date caption
  ctx.fillStyle = '#6B7280';
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(data.earnedDateLabel, cx, cardY + 638);

  // Optional line completion strip for Passport card
  if (data.mode === 'passport' && data.lineBreakdown && data.lineBreakdown.length > 0) {
    const stripY = cardY + 670;
    const gap = 14;
    const totalW = cardW - 112;
    const itemW = (totalW - gap * (data.lineBreakdown.length - 1)) / data.lineBreakdown.length;

    data.lineBreakdown.forEach((item, idx) => {
      const ix = cardX + 56 + idx * (itemW + gap);
      const info = KRL_LINES[item.lineId];
      ctx.fillStyle = '#F9FAFB';
      drawRoundedRect(ctx, ix, stripY, itemW, 74, 14);
      ctx.fill();
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, ix, stripY, itemW, 74, 14);
      ctx.stroke();

      ctx.fillStyle = info?.color ?? '#111827';
      ctx.font = '800 20px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(item.lineId, ix + itemW / 2, stripY + 30);

      ctx.fillStyle = '#111827';
      ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`${item.visited}/${item.total}`, ix + itemW / 2, stripY + 58);
    });
  }

  // Bottom 3-Column Stats Band
  const statsY = cardY + cardH - 160;
  ctx.fillStyle = '#F9FAFB';
  drawRoundedRect(ctx, cardX + 44, statsY, cardW - 88, 112, 22);
  ctx.fill();
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, cardX + 44, statsY, cardW - 88, 112, 22);
  ctx.stroke();

  const cols = [
    { label: 'STASIUN DICAP', value: `${data.stampedStations}/${data.totalStations}` },
    { label: 'LENCANA', value: `${data.unlockedBadgesCount}/${data.totalBadgesCount}` },
    { label: 'STREAK / LV', value: `${data.weekdayStreak}h · Lv.${data.level}` },
  ];

  const colW = (cardW - 88) / cols.length;
  cols.forEach((col, i) => {
    const colCx = cardX + 44 + colW * i + colW / 2;
    if (i > 0) {
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cardX + 44 + colW * i, statsY + 22);
      ctx.lineTo(cardX + 44 + colW * i, statsY + 90);
      ctx.stroke();
    }
    ctx.fillStyle = '#6B7280';
    ctx.textAlign = 'center';
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(col.label, colCx, statsY + 42);

    ctx.fillStyle = '#111827';
    ctx.font = '800 30px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(col.value, colCx, statsY + 84);
  });

  // Footer caption outside card
  ctx.fillStyle = '#6B7280';
  ctx.textAlign = 'center';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `Si Geprek · ${data.rankTitle} · KRL Jabodetabek`,
    cx,
    size - 34
  );

  return canvas;
}

export async function shareOrDownloadBadgeCard(
  canvas: HTMLCanvasElement,
  filename: string,
  shareTitle: string,
  shareText: string
): Promise<'shared' | 'downloaded' | 'cancelled' | 'failed'> {
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png', 1);
    } catch {
      resolve(null);
    }
  });

  if (!blob) return 'failed';

  // Prefer native Web Share API with PNG File on supported mobile browsers
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to download fallback
    }
  }

  return downloadBadgeCanvas(blob, filename);
}

export function downloadBadgeCanvas(blob: Blob, filename: string): 'downloaded' | 'failed' {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

export async function triggerDirectPngDownload(
  canvas: HTMLCanvasElement,
  filename: string
): Promise<'downloaded' | 'failed'> {
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png', 1);
    } catch {
      resolve(null);
    }
  });
  if (!blob) return 'failed';
  return downloadBadgeCanvas(blob, filename);
}
