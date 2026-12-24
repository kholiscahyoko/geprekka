# Geprekka — Project Handoff Guide (GitLab & Coding Agents)

This guide summarizes the architecture, commands, conventions, and suggested Git commit plan so a developer or coding agent (such as Antigravity) can immediately onboard, version-control, and extend **Geprekka**.

---

## 1. Product Scope & Principles
- **App Name:** Geprekka (offline-first Jakarta KRL Commuter Line Jabodetabek companion).
- **Strict Scope:** KRL Commuter Line only (Bogor, Cikarang, Rangkasbitung, Tangerang, Tanjung Priok). No MRT/LRT/Transjakarta integration.
- **Offline-First:** Core schedules, 5-level crowding density matrix (`Sepi`, `Okay`, `Ramai`, `Padat`, `Geprek`), Si Geprek V-Pet progression, and cached `@CommuterLine` posts work without network connectivity.
- **Utility-First UI:** Critical departure times, platforms, and transit routes are never blocked by animations or modals.

---

## 2. Tech Stack & Commands
- **Frontend:** React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide icons, Vite 8 + `vite-plugin-pwa`.
- **Backend:** Express (`server.ts`) running via `tsx` in dev (with `vite.middlewares`) and serving `dist/` in production on port `3000`.
- **Local Scripts (`package.json`):**
  - `npm install` — Install dependencies.
  - `npm run dev` — Start full-stack dev server (`http://localhost:3000`).
  - `npm run lint` — TypeScript type check (`tsc --noEmit`).
  - `npm run build` — Production build (`dist/` including PWA manifest & service worker).
  - `npm start` — Run production Express server (`node server.ts`).

---

## 3. Environment Variables (`.env.example`)
All core features work with **zero environment variables**. Optional server-side vars:
- `PORT` — Server port (default `3000`).
- `X_BEARER_TOKEN` — Optional X API v2 Bearer Token for direct verbatim `@CommuterLine` timeline fetching. If unset, `/api/commuterline/updates` automatically falls back to live indexed public `@CommuterLine` X posts.
- `GEMINI_API_KEY` — Optional, reserved for future server-side AI features (currently unused at runtime).
- `APP_URL` — Optional public app URL.

---

## 4. Architecture & File Map

### Server (`server.ts`)
- `GET /api/kci/trips/:from/:to` — Proxies & matches full-day KCI trips (Shiori Labs Commute API) with 5–30 min in-memory cache.
- `GET /api/kci/train/:tripNumber` — Resolves stop-by-stop timetable for a specific KA number.
- `GET /api/kci/station/:code/timetable` — Full-day departure list for a single station.
- `GET /api/commuterline/updates` — Hybrid official `@CommuterLine` feed (X API v2 if `X_BEARER_TOKEN` set, else indexed X RSS parser). Supports `?force=1` with 30s cooldown and 3-minute cache.
- Production static server sets `Cache-Control: no-cache, no-store, must-revalidate` on `sw.js`, `sw-push.js`, `manifest.webmanifest`, and `index.html`.

### Frontend (`src/`)
- **Entry & Shell:** `src/main.tsx` (PWA SW registration + auto-update), `src/App.tsx` (tabs, persisted state, header controls).
- **Main Views:**
  - `src/components/CommuteHome.tsx` — Home route workspace, next trains, density strip, Si Geprek dock, `@CommuterLine` card, community reports.
  - `src/components/ScheduleExplorer.tsx` — Full station & KA number schedule browser.
  - `src/components/CarPositionGuide.tsx` — Best car/door guide for station exits & escalators.
  - `src/components/TransitSurvival.tsx` — Multi-line KRL transfer planner & hub tips.
  - `src/components/FollowedTrainTracker.tsx` — Real-time WIB ride tracker, PA chime, push alerts, and ride Check-In/Tap-Out.
- **Si Geprek V-Pet & Density Engine:**
  - `src/utils/petStateResolver.ts` — Deterministic 4-tier priority state resolver.
  - `src/utils/petRepository.ts` — Local DB (`localStorage`), XP/Jagung economy, GPS/Schedule check-in, anti-cheat guardrails.
  - `src/utils/densityMatrixEngine.ts` + `src/data/krlDensityMatrix.json` — 5-level crowding lookup (`Sepi`, `Okay`, `Ramai`, `Padat`, `Geprek`).
  - `src/components/SiGeprekDock.tsx`, `src/components/SiGeprekSprite.tsx`, `src/data/geprekkaMicrocopy.ts`, `docs/si-geprek-sprite-prompts.md`.
- **PWA, Push & Official Feed:**
  - `src/components/PWAInstallButton.tsx`, `src/hooks/usePWAInstall.ts`
  - `src/components/NotificationCenterButton.tsx`, `src/utils/pwaNotifications.ts`, `public/sw-push.js`
  - `src/components/OfflineIndicator.tsx`, `src/hooks/useOnlineStatus.ts`
  - `src/components/CommuterLineFeedCard.tsx`

### Client `localStorage` Keys
- `geprekka_home_station`, `geprekka_work_station`, `geprekka_favorite_routes`, `geprekka_default_favorite_route`
- `geprekka_mode_times`, `geprekka_theme`, `geprekka_crowd_reports`, `geprekka_followed_train`
- `geprekka_pet_db_v1` (Si Geprek profile, trip sessions, reward ledger, unlocked items)
- `geprekka_notif_prefs_v1` (Push alert toggles)
- `geprekka_commuterline_feed_v1` (Offline cache of `@CommuterLine` posts)

---

## 5. Suggested Git Commit Sequence (For Initial GitLab Import)
If initializing a fresh Git repository from the ZIP, an agent can either make one clean initial commit or split into logical Conventional Commits:

1. `chore: initialize vite, react, tailwind, and express project scaffolding`
   - `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `metadata.json`, `.env.example`, `.gitignore`, `src/index.css`
2. `feat(krl): add offline KRL schedules, route planner, car guide, and timetable proxy`
   - `server.ts`, `src/types/krl.ts`, `src/data/krlData.ts`, `src/utils/scheduleEngine.ts`, `src/services/shioriApi.ts`, `src/components/CommuteHome.tsx`, `src/components/ScheduleExplorer.tsx`, `src/components/CarPositionGuide.tsx`, `src/components/TransitSurvival.tsx`, `src/components/FollowedTrainTracker.tsx`, `src/components/ReportModal.tsx`, `src/components/StationSelect.tsx`, `src/components/DataSourceInfoButton.tsx`
3. `feat(density): add 5-level Geprek-ometer matrix (Sepi/Okay/Ramai/Padat/Geprek)`
   - `src/data/krlDensityMatrix.json`, `src/utils/densityMatrixEngine.ts`, `src/components/GeprekMeter.tsx`, `src/components/DensityPatternStrip.tsx`
4. `feat(mascot): add Si Geprek V-Pet state resolver, offline economy, and layered sprites`
   - `src/utils/petStateResolver.ts`, `src/utils/petRepository.ts`, `src/data/krlStationCoords.ts`, `src/data/geprekkaMicrocopy.ts`, `src/components/SiGeprekDock.tsx`, `src/components/SiGeprekSprite.tsx`, `src/components/ChickenMascot.tsx`, `src/assets/images/*`, `docs/si-geprek-sprite-prompts.md`
5. `feat(pwa): configure installable PWA, icons, push notifications, and auto-update`
   - `public/*`, `src/main.tsx`, `src/hooks/usePWAInstall.ts`, `src/hooks/useOnlineStatus.ts`, `src/utils/pwaNotifications.ts`, `src/components/PWAInstallButton.tsx`, `src/components/NotificationCenterButton.tsx`, `src/components/OfflineIndicator.tsx`
6. `feat(feed): add offline-cached official @CommuterLine updates card`
   - `src/components/CommuterLineFeedCard.tsx`
7. `docs: add changelog and project handoff guide`
   - `CHANGELOG.md`, `HANDOFF.md`

---

## 6. Known Limitations & Next Tasks for Agents
- **`@CommuterLine` Feed Coverage:** Without `X_BEARER_TOKEN`, the fallback relies on Google's indexed X RSS (`site:x.com/CommuterLine/status`), which can lag or omit unindexed posts (e.g., real-time *Informasi Cuaca* weather updates).
  - *Quick win:* Add a third RSS query for weather/condition tweets (`"cuaca" OR "hujan" OR "terpantau"`) in `server.ts`.
  - *Full solution:* Configure `X_BEARER_TOKEN` in production secrets for direct X API v2 timeline access.
- **Background Web Push (when app is completely closed):** `public/sw-push.js` already handles incoming Web Push `push` events; to trigger push alerts while the browser is closed, add a VAPID key pair and push subscription endpoint in `server.ts`.
