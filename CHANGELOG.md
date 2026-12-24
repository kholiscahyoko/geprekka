# Changelog — Geprekka

Chronological record of features and iterations built for **Geprekka** (offline-first Jakarta KRL Commuter Line Jabodetabek app + Si Geprek companion).

---

## [0.8.0] — Persistent "Kereta yang Anda Ikuti" Home Panel & 2-Hour Arrival Retention
- **Top Home Panel (`src/components/FollowedTrainHomePanel.tsx`, `src/components/CommuteHome.tsx`)**: Added a persistent **"Kereta yang Anda Ikuti"** card at the top of Beranda so commuters returning after closing the app immediately see and open their followed train without browsing schedules again.
- **Arrival Flag & 2-Hour Auto-Expiry (`src/utils/followedTrainLifecycle.ts`, `src/types/krl.ts`, `src/App.tsx`)**: Flags arrived trains with **"Kereta Anda sudah tiba di tujuan"**, keeps them saved for 2 hours after arrival (recomputed dynamically if alight station or delay offset changes), and automatically clears them afterward.
- **Single-Train Replacement (`src/App.tsx`, `src/components/FollowedTrainTracker.tsx`)**: Enforced one active followed train at a time with explicit replacement feedback when choosing a new train, avoided blocking Home with an auto-popup modal on app reopen, and aligned arrival OS push notifications with the new message.

## [0.7.0] — PWA Auto-Update Hardening
- **Service Worker auto-refresh (`src/main.tsx`)**: Added foreground (`visibilitychange`) and periodic (10-minute) `registration.update()` checks plus safe `controllerchange` auto-reload so installed PWAs pick up newly published builds without reinstallation.
- **No-cache headers for PWA entrypoints (`server.ts`)**: Configured `Cache-Control: no-cache, no-store, must-revalidate` on `sw.js`, `sw-push.js`, `manifest.webmanifest`, and `index.html` in production static serving.

## [0.6.0] — Official `@CommuterLine` Updates Feed
- **Backend hybrid feed (`server.ts`)**: Added `GET /api/commuterline/updates` with server-side caching (3 min TTL) and refresh cooldown (30s).
  - Uses **official X API v2** when `X_BEARER_TOKEN` is configured in `.env`.
  - Falls back automatically to live indexed public `@CommuterLine` X posts (`site:x.com/CommuterLine/status`) filtered to exclude customer-support replies, auto-classified by category (`gangguan`, `rekayasa`, `padat`, `info`) and KRL line tag.
- **Offline-cached UI card (`src/components/CommuterLineFeedCard.tsx`)**: Placed on the **Beranda** sidebar (`src/components/CommuteHome.tsx`) below Si Geprek with `localStorage` offline caching, manual refresh, expandable post list, and validated external `https` links to X.
- **Environment docs (`.env.example`)**: Documented optional `X_BEARER_TOKEN`.

## [0.5.0] — Installable PWA & Push Notifications
- **PWA Manifest & Workbox (`vite.config.ts`, `index.html`, `tsconfig.json`)**: Configured `vite-plugin-pwa` (`registerType: 'autoUpdate'`), full standalone manifest, offline precaching of bundles and sprites, Google Fonts runtime caching, and iOS Safari meta tags.
- **Custom brand icons (`public/`)**: Generated `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png` (180×180), and `icon.svg`.
- **Service Worker push handler (`public/sw-push.js`)**: Added `push` and `notificationclick` listeners for OS-level notifications and window focus/open handling.
- **Install & notification UI (`src/components/PWAInstallButton.tsx`, `src/components/NotificationCenterButton.tsx`, `src/components/OfflineIndicator.tsx`, `src/hooks/usePWAInstall.ts`, `src/hooks/useOnlineStatus.ts`, `src/utils/pwaNotifications.ts`)**:
  - In-app **Install** button (native `beforeinstallprompt` + guided iOS Safari instructions, auto-hides in standalone mode).
  - **Notification Center** modal in the header for permission request, commuter alert toggles, and instant test notifications.
  - Wired OS push alerts into `FollowedTrainTracker.tsx` (approaching alight station & departure <= 5 min) and `SiGeprekDock.tsx` (Tap Out XP unlocked).

## [0.4.0] — Simplified 5-Level Density Labels
- **Density scale labels (`src/data/krlDensityMatrix.json`, `src/utils/densityMatrixEngine.ts`, `src/components/GeprekMeter.tsx`, `src/components/DensityPatternStrip.tsx`, `src/components/SiGeprekDock.tsx`)**: Standardized the 5 crowding levels across all charts, meters, and UI to simple Indonesian commuter labels: **Sepi**, **Okay**, **Ramai**, **Padat**, **Geprek**.

## [0.3.0] — Si Geprek Mascot, V-Pet Progression & 4-Layer Sprites
- **Deterministic State Resolver (`src/utils/petStateResolver.ts`)**: 4-tier priority engine resolving KRL transfer hub alerts (`MRI`, `THB`, `DU`, `KPB`, `JAKK`, arrival), timetable urgency (`< 4m`, `> 15m`, last train), 5-level density patterns, and off-hours depot sleep (`00:00–04:00 WIB`).
- **Offline V-Pet Repository & Anti-Cheat (`src/utils/petRepository.ts`, `src/data/krlStationCoords.ts`)**:
  - Dual verification modes: GPS-assisted (`150m` offline geofence, 100% reward) and Schedule Check-In (60% reward).
  - Peak-hour, density, transit-hub, and happy-pet XP multipliers, progression curve `100 * L^1.45`, weekday streak (Sat/Sun freeze), cosmetic shop & hub mastery unlocks, idempotent reward ledger, monotonic clock guardrails, 20-minute cooldown, and 4 rewarded trips/day cap.
- **5-Level Common Density Pattern Matrix (`src/data/krlDensityMatrix.json`, `src/utils/densityMatrixEngine.ts`, `src/components/DensityPatternStrip.tsx`)**: Offline heuristic lookup by line, station, direction, day type, and WIB time window with interactive 24-hour curve strip.
- **Bahasa Indonesia microcopy & sprite assets (`src/data/geprekkaMicrocopy.ts`, `src/components/SiGeprekSprite.tsx`, `src/components/SiGeprekDock.tsx`, `src/components/ChickenMascot.tsx`, `docs/si-geprek-sprite-prompts.md`)**: 10 illustrated Si Geprek state sprites plus live 4-layer vector rig (`Base_Body`, `Face_Expression`, `Head_Slot`, `Chest_Prop_Slot`) with feed and poke micro-interactions.

## [0.2.0] — Live Train Tracker & Shiori Labs Timetable Sync
- **Express timetable proxy (`server.ts`, `src/services/shioriApi.ts`)**: Added `/api/kci/trips/:from/:to`, `/api/kci/train/:tripNumber`, and `/api/kci/station/:code/timetable` with in-memory caching and automatic offline fallback.
- **Followed Train Tracker (`src/components/FollowedTrainTracker.tsx`)**: Real-time WIB stop-by-stop progress tracker, delay offset controls, PA chime alarm, and integrated Si Geprek ride companion check-in/tap-out.

## [0.1.0] — Core Offline KRL Commuter App
- **Core tabs (`src/App.tsx`, `src/components/CommuteHome.tsx`, `src/components/ScheduleExplorer.tsx`, `src/components/CarPositionGuide.tsx`, `src/components/TransitSurvival.tsx`)**:
  - Offline Gapeka schedule engine (`src/data/krlData.ts`, `src/utils/scheduleEngine.ts`) across Bogor, Cikarang, Rangkasbitung, Tangerang, and Tanjung Priok lines.
  - Home/Work route switcher, saved favorite routes, time-mode simulation (`Live`, `Berangkat`, `Siang`, `Pulang`), dark mode, exit-car position guide, Manggarai/hub transit guide, and local 1-tap crowd reporting (`src/components/ReportModal.tsx`).
