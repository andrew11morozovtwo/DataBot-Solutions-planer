---
name: Vite development service worker
description: Keep the offline worker from serving stale Vite modules during development.
---

In the personal planner, the offline Service Worker shares the app's root scope with browser reminders. Replit's Vite preview proxy redirects worker-script requests, so keep PWA worker registration disabled in Vite dev mode; production builds still register it. If dev-worker registration is enabled in another environment, bypass Vite's `/@...`, `/src/`, and `/node_modules/` module URLs while caching built production assets.

**Why:** The Replit preview proxy rejects redirected Service Worker scripts. Separately, caching transformed modules from an older Vite dependency-optimizer generation can mix React runtimes and cause invalid hook calls, leaving routes such as Settings blank.

**How to apply:** Keep `devOptions.enabled` false for the Replit preview, verify the Settings route after restarting Vite, and test offline behavior against the production build.
