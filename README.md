# Kids Playground — Cross-Platform Progressive Web App (PWA)

Kids Playground is a local-first, privacy-focused Progressive Web App built with React, Vite, TypeScript, Tailwind CSS, IndexedDB, `vite-plugin-pwa`, and Firebase (Firestore + Google Auth).

## Included Features
- **All 9 Child-Facing Sections**: For You, Watch, Music (Web Audio offline synth & jam pads), Play (offline Mosaic Match & Orbit Catch), Create (touch sketchpad, `MediaRecorder` video & voice story capture), Explore (adult-managed curated browser with graceful iframe-block fallbacks), My Space (Originals vs Temporary Shared Copies vs Keepsakes + Activity + IndexedDB storage estimate), Friends (closed circle + QR generator/scanner), and protected on-device Adult Section.
- **Separate Adult Companion Mode**: Full-screen dashboard accessible via the sidebar or `/?mode=companion`, managing linked children, dual-adult friend approvals, content approvals/moderation, Explore websites, expiration policy, and audit activity.
- **Local-First Architecture**: Large media blobs and structured records persist in IndexedDB (`kids-playground-db`). Basic local use requires no account or subscription.
- **Server-Enforced Security**: `firestore.rules` enforces verified adult emails, 14-day maximum share expiration on reads, single-use expiring QR invitations, and dual-adult approval for friendships.

## Build & Run
```bash
npm install
npm run lint
npm run build
npm run preview
```

## Deploy over HTTPS
Deploy the built `dist/` bundle to any HTTPS host (Firebase Hosting, Cloud Run, Netlify, or Vercel). HTTPS is required for Service Worker caching, `beforeinstallprompt`, and camera/microphone capture.

## Install on Devices
- **Android (Chrome / Edge / Samsung Internet)**: Tap **Install App** in the sidebar/menu or use the browser's "Add to Home screen" prompt. Launches standalone with maskable icon support.
- **iPad & iPhone (Safari)**: Tap **Share → Add to Home Screen**. Kids Playground caches the app shell for offline use. Note that iOS Safari does not run background sync while closed; cloud updates refresh automatically when opened online.
- **Desktop (Chrome / Edge)**: Click the install button in the app or the browser address bar icon.

## Updating the PWA
Workbox (`vite-plugin-pwa`) is configured with `registerType: 'autoUpdate'`. Each new production build replaces the precache manifest automatically on the next load.

## Android-to-Web Notes
- Native `WebView` → sandboxed `<iframe>` with explicit fallback cards for sites that block embedding via `X-Frame-Options` / CSP.
- Native Room/SQLite + internal files → IndexedDB structured stores and binary `Blob` storage.
- Native camera/QR scanner → `MediaRecorder` + `getUserMedia` + `jsqr`, with image-upload and short-code entry fallbacks.
- Native background WorkManager → online-resume synchronization (respecting iOS Safari limitations).
