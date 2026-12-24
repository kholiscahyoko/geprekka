import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Download,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  CommuterNotifPrefs,
  getNotificationPermission,
  isPushSupported,
  loadNotifPrefs,
  requestNotificationPermission,
  saveNotifPrefs,
  sendTestNotification,
  subscribeNotifPrefs,
} from '../utils/pwaNotifications';

export function NotificationCenterButton() {
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [prefs, setPrefs] = useState<CommuterNotifPrefs>(() => loadNotifPrefs());
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const { isIOS, isInstalled, isInstallable, install } = usePWAInstall();

  useEffect(() => {
    const syncPrefs = () => setPrefs(loadNotifPrefs());
    return subscribeNotifPrefs(syncPrefs);
  }, []);

  useEffect(() => {
    if (!open) return;
    setPermission(getNotificationPermission());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const anyEnabled = prefs.alightAlert || prefs.departureAlert || prefs.tapOutAlert;
  const isActive = permission === 'granted' && anyEnabled;
  const iosNeedsHomeScreen = isIOS && !isInstalled;

  const handleEnableNotifications = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const next = await requestNotificationPermission();
      setPermission(next);
      if (next === 'granted') {
        const sent = await sendTestNotification();
        setFeedback(
          sent
            ? 'Notifikasi push aktif! Pesan sambutan dari Si Geprek sudah dikirim.'
            : 'Izin notifikasi aktif.'
        );
      } else if (next === 'denied') {
        setFeedback(
          'Izin ditolak browser. Aktifkan kembali lewat Pengaturan Situs (ikon gembok di address bar).'
        );
      } else if (next === 'unsupported') {
        setFeedback('Browser ini belum mendukung Web Push Notification.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePref = (key: keyof CommuterNotifPrefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    saveNotifPrefs(next);
  };

  const handleSendTest = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const sent = await sendTestNotification();
      setFeedback(
        sent
          ? 'Notifikasi tes terkirim! Cek panel notifikasi perangkat kamu.'
          : 'Gagal mengirim notifikasi. Pastikan izin notifikasi perangkat tidak dibisukan.'
      );
    } finally {
      setBusy(false);
    }
  };

  const pushReady = isPushSupported();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Pengaturan notifikasi push"
        title="Notifikasi Push KRL"
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-700 transition-colors hover:border-neutral-900 hover:bg-white hover:text-neutral-950 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200 dark:hover:border-white"
      >
        {permission === 'denied' ? (
          <BellOff className="h-4 w-4 text-neutral-400" />
        ) : isActive ? (
          <BellRing className="h-4 w-4 text-[#D92B2B]" />
        ) : (
          <Bell className="h-4 w-4" />
        )}
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0D0F12]"
          />
        )}
      </button>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pengaturan Notifikasi Push Geprekka"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className="w-full max-w-md overflow-hidden rounded-t-3xl border border-neutral-200 bg-white shadow-2xl sm:rounded-2xl dark:border-neutral-800 dark:bg-[#15181E]">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D92B2B]/10 text-[#D92B2B]">
                    <BellRing className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-neutral-950 dark:text-white">
                      Notifikasi Push KRL
                    </h2>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Pengingat stasiun turun & Tap Out langsung ke perangkat
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Tutup pengaturan notifikasi"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 px-5 py-4">
                {/* Permission Status Banner */}
                {iosNeedsHomeScreen ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                    <div className="font-bold">Khusus iPhone / iPad (iOS)</div>
                    <p className="mt-1 leading-relaxed text-[11px]">
                      Safari iOS mewajibkan aplikasi dipasang ke Layar Utama terlebih dahulu (Share → Tambah ke Layar Utama) agar notifikasi push dapat diaktifkan.
                    </p>
                  </div>
                ) : permission === 'granted' ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                          Notifikasi Push Aktif
                        </div>
                        <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                          {pushReady ? 'Service Worker & Push siap menerima pengingat' : 'Notifikasi sistem aktif'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSendTest}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Send className="h-3 w-3" />
                      <span>Tes</span>
                    </button>
                  </div>
                ) : permission === 'denied' ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/80 p-3.5 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D92B2B]" />
                    <div className="leading-relaxed">
                      <div className="font-bold">Notifikasi diblokir browser</div>
                      <p className="mt-0.5 text-[11px]">
                        Buka ikon pengaturan situs di sebelah URL browser, ubah izin <strong>Notifications</strong> menjadi <strong>Allow</strong>, lalu muat ulang halaman.
                      </p>
                    </div>
                  </div>
                ) : permission === 'unsupported' ? (
                  <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#0D0F12] dark:text-neutral-400">
                    Browser ini belum mendukung Web Push Notification. Coba gunakan Chrome, Edge, Firefox, atau Safari iOS (dari Layar Utama).
                  </div>
                ) : (
                  <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-[#0D0F12]">
                    <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                      Izinkan Geprekka mengirim notifikasi perangkat saat kereta mendekati stasiun turun atau saat hadiah Tap Out Si Geprek sudah terbuka.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleEnableNotifications}
                      className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[#D92B2B] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-50"
                    >
                      <BellRing className="h-4 w-4" />
                      <span>{busy ? 'Meminta Izin...' : 'Aktifkan Notifikasi Push'}</span>
                    </button>
                  </div>
                )}

                {/* Alert Preferences */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                    Jenis Pengingat Commuter
                  </div>

                  {(
                    [
                      {
                        key: 'alightAlert',
                        title: 'Alarm Stasiun Turun & Transit',
                        desc: 'Kirim push 1 stasiun sebelum stasiun tujuan saat mengikuti kereta.',
                      },
                      {
                        key: 'tapOutAlert',
                        title: 'Pengingat Tap Out Si Geprek',
                        desc: 'Kirim push saat sesi perjalanan siap Tap Out untuk klaim XP & Jagung.',
                      },
                      {
                        key: 'departureAlert',
                        title: 'Pengingat Keberangkatan (< 5 Menit)',
                        desc: 'Peringatan cepat saat kereta yang diikuti sebentar lagi masuk peron.',
                      },
                    ] as const
                  ).map((item) => {
                    const checked = prefs[item.key];
                    return (
                      <label
                        key={item.key}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white px-3.5 py-2.5 transition-colors hover:border-neutral-300 dark:border-neutral-800 dark:bg-[#0D0F12] dark:hover:border-neutral-700"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                            {item.desc}
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={() => handleTogglePref(item.key)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                            checked
                              ? 'bg-[#D92B2B]'
                              : 'bg-neutral-300 dark:bg-neutral-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              checked ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </label>
                    );
                  })}
                </div>

                {/* Quick Install shortcut inside Notification modal if browser supports native install */}
                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-800 transition-colors hover:border-neutral-900 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
                  >
                    <Download className="h-3.5 w-3.5 text-[#D92B2B]" />
                    <span>Install Geprekka sebagai Aplikasi (PWA)</span>
                  </button>
                )}

                {feedback && (
                  <div
                    role="status"
                    className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-[#0D0F12] dark:text-neutral-200"
                  >
                    {feedback}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
