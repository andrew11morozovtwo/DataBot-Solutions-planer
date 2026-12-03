---
name: Vite development service worker
description: Keep the offline worker from serving stale Vite modules during development.
---

In the personal planner, the offline Service Worker shares the app's root scope with browser reminders. During development, it must bypass Vite's `/@...`, `/src/`, and `/node_modules/` module URLs; built production assets can still use the offline cache.

**Why:** Caching transformed modules from an older Vite dependency-optimizer generation can mix React runtimes and cause invalid hook calls, leaving routes such as Settings blank.

**How to apply:** Preserve these development-path exclusions when changing the worker's fetch strategy or Vite PWA settings. After restarting the dev server, verify a lazy-loaded route such as Settings before treating the preview as healthy.
