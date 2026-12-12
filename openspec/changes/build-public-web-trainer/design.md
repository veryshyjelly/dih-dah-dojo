## Shared core
Rust timing, synthesis, input history, scoring, estimation, planner, controller and record/progress queries become dojo-core. Native modules re-export these types. Wall clocks are injected for browser use; binary field order and marker discriminants remain unchanged. dojo-wasm exposes typed JSON projections in memory and Postcard records/checkpoints for durable storage.
## Browser execution
A dedicated worker owns the learner/session engine and expensive analysis. A preinitialized Rust AudioWorklet owns sample-clock playback, ramps, pause/stop and bounded catch-up gaps. Input receipt and rendering stay independent of analysis, storage and networking. No transmitted text or revealing pattern is displayed during scored listening. Browser timestamps remain estimated.
## Public product
React/TypeScript/Vite static frontend with self-hosted Monaspace Neon, warm surfaces, dark ink and teal/amber accents. Public listening tools and a bounded recognition demo need no account. Guided training and sync require Google/GitHub sign-in. Keyboard and touch have separate profiles. Manual drills never qualify adaptive gates.
## Persistence and API
Node/Hono and Better Auth run in a non-root ARM64 Node container. SQLite WAL stores accounts and immutable versioned binary blocks/checkpoints with owner, source, input profile and revision indexes. Stable block IDs and optimistic revisions prevent duplicate or stale state overwrites. The server evaluates records in a bounded worker; stale blocks are extra practice without adaptive updates. IndexedDB retains an owner-scoped binary outbox until acknowledged. Origin/credentialed CORS are restricted to the configured frontend.
## Operations
Static assets deploy to Cloudflare without server functions. The shared application tunnel routes only dojoapi.veryshyjelly.in to the private Dojo Service on port 8787. A single writer mounts a previously restored claim. Keep runtime secrets outside Git and retain daily SQLite snapshots. Restore rehearsal and owner login checks gate promotion.
## Boundaries
No paid Cloudflare services, subscriptions, sending trainer, leaderboard or native-history import. Native history is preserved. Physical timing gate stays open.
