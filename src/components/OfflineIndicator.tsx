import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 left-4 z-40 inline-flex items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50/95 px-3.5 py-2 text-xs font-semibold text-amber-950 shadow-lg backdrop-blur-md md:bottom-5 dark:border-amber-800/70 dark:bg-amber-950/90 dark:text-amber-100"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
      <span>Mode Offline · Jadwal KRL & Si Geprek tetap aktif</span>
    </div>
  );
}
