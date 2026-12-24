import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  // Mandatory: auto-hide once running in standalone installed mode
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={installing}
        aria-label="Install aplikasi Geprekka"
        title="Install Geprekka ke layar utama"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-800 whitespace-nowrap shrink-0 transition-colors hover:border-neutral-900 hover:bg-white disabled:opacity-60 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-100 dark:hover:border-white"
      >
        <Download className="h-4 w-4 text-[#D92B2B]" />
        <span className="hidden sm:inline">{installing ? 'Memasang...' : 'Install'}</span>
      </button>

      {guideOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cara Install Aplikasi Geprekka"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setGuideOpen(false);
            }}
          >
            <div className="w-full max-w-md overflow-hidden rounded-t-3xl border border-neutral-200 bg-white shadow-2xl sm:rounded-2xl dark:border-neutral-800 dark:bg-[#15181E]">
              <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/pwa-192x192.png"
                    alt="Ikon Geprekka"
                    className="h-9 w-9 rounded-xl object-cover"
                  />
                  <div>
                    <h2 className="text-sm font-bold text-neutral-950 dark:text-white">
                      Install Geprekka
                    </h2>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Akses jadwal KRL offline & notifikasi push dari layar utama
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Tutup panduan install"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 px-5 py-4 text-xs text-neutral-700 dark:text-neutral-300">
                {isIOS ? (
                  <ol className="space-y-3">
                    <li className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#D92B2B]/10 font-mono text-xs font-bold text-[#D92B2B]">
                        1
                      </span>
                      <div className="leading-relaxed">
                        Ketuk tombol <strong className="inline-flex items-center gap-1 font-semibold text-neutral-950 dark:text-white"><Share className="h-3.5 w-3.5" /> Bagikan (Share)</strong> di bar bawah Safari.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#D92B2B]/10 font-mono text-xs font-bold text-[#D92B2B]">
                        2
                      </span>
                      <div className="leading-relaxed">
                        Gulir ke bawah lalu pilih{' '}
                        <strong className="inline-flex items-center gap-1 font-semibold text-neutral-950 dark:text-white">
                          <PlusSquare className="h-3.5 w-3.5" /> Tambah ke Layar Utama
                        </strong>{' '}
                        (Add to Home Screen).
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#D92B2B]/10 font-mono text-xs font-bold text-[#D92B2B]">
                        3
                      </span>
                      <div className="leading-relaxed">
                        Ketuk <strong className="font-semibold text-neutral-950 dark:text-white">Tambah</strong>. Buka Geprekka dari ikon layar utama untuk pengalaman penuh & notifikasi push iOS.
                      </div>
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-3">
                    <li className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#D92B2B]/10 font-mono text-xs font-bold text-[#D92B2B]">
                        1
                      </span>
                      <div className="leading-relaxed">
                        Buka menu browser (ikon titik tiga <strong className="font-semibold text-neutral-950 dark:text-white">⋮</strong>) atau ikon{' '}
                        <strong className="inline-flex items-center gap-1 font-semibold text-neutral-950 dark:text-white">
                          <Smartphone className="h-3.5 w-3.5" /> Install
                        </strong>{' '}
                        di sebelah kanan kolom alamat.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#D92B2B]/10 font-mono text-xs font-bold text-[#D92B2B]">
                        2
                      </span>
                      <div className="leading-relaxed">
                        Pilih <strong className="font-semibold text-neutral-950 dark:text-white">Install aplikasi</strong> atau{' '}
                        <strong className="font-semibold text-neutral-950 dark:text-white">Tambahkan ke layar utama</strong>.
                      </div>
                    </li>
                  </ol>
                )}

                <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 text-[11px] text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Setelah terpasang, seluruh jadwal KRL, Geprek-ometer, dan Si Geprek tetap berjalan lancar meski tanpa sinyal di stasiun bawah tanah.
                  </span>
                </div>
              </div>

              <div className="border-t border-neutral-200 px-5 py-3 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="min-h-[40px] w-full rounded-xl bg-neutral-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
