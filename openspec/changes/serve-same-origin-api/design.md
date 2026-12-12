# Dojo browser routing

## Context

Today the custom domain serves static assets. The production workflow selects a separate API origin. The backend already owns /api; exposing the gateway hostname to browsers would unnecessarily couple their sessions. The operator removed both legacy public routes; do not restore them.

## Goals / Non-Goals

Keep browser requests on dojo.veryshyjelly.in, retain the backend contract and share one tunnel. Do not move the database, change business rules, modify unrelated tunnel routes or deploy to production as part of proposal review.

## Decisions

1. Use [selective Worker routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/) with run_worker_first for both /api and /api/*, an ASSETS binding for other requests and existing SPA handling. Retain explicit local overrides only. Pass /api/session to https://api.veryshyjelly.in/dojo/api/session. Fix the target in server code; reject ambiguous encoded separators, traversal and prefix escapes. Never accept a destination from the client.
2. Use separate Cloudflare Access service-auth policies and secrets per project prefix. Require a valid matching identity even for anonymous application endpoints. Remove incoming service/forwarding credentials, inject only the Worker's own service headers from secrets, and strip gateway credentials before the app. Preserve the original Origin and Fetch Metadata, method, query, application cookies, content headers and streamed body. Do not synthesize browser trust. Use manual redirects, no automatic retries, no shared cache and separate Set-Cookie headers. Suppress gateway cookies, sensitive logs and credential-bearing redirects. Fail closed on missing configuration or unexpected access challenges.
3. In infrastructure use an internal Traefik Gateway API listener behind cantor-apps, with centrally controlled HTTPRoutes for /dojo/api (segment match) rewriting to /api on the existing dojo Service. Restrict namespace attachment and backend references; allow connector-to-gateway and gateway-to-app traffic only, retaining necessary provider and internal egress. No NodePort, public dashboard or wildcard backend. Verify actual path rewrite, policy enforcement and unmatched-route rejection. Keep the existing Grafana route and terminal 404.
4. Stage on an isolated test route first. Prevent automatic main deployments from activating the proxy prematurely. Before changing DNS for api.veryshyjelly.in, verify rejection of unprefixed /api, credentials and single authoritative writer. Require operator confirmation for DNS and each frontend promotion. Never redirect between old and new hosts to transfer cookies. Revert frontend, gateway and auth configuration together against current data; after any new writes reconcile state before resuming an older origin.
5. Change both APP_ORIGIN and API_ORIGIN to https://dojo.veryshyjelly.in at promotion. Register https://dojo.veryshyjelly.in/api/auth/callback/google and https://dojo.veryshyjelly.in/api/auth/callback/github. Add the Google URI before switching; coordinate GitHub's single callback with a short login freeze, drain in-flight logins and record its previous URL for rollback. Preserve AUTH_SECRET and provider clients. Remove production VITE_API_ORIGIN injection and the hardcoded fallback; tighten connect-src after transition. Do not invalidate existing sessions or broaden cookie Domain.

## Risks / Trade-offs

Host-only cookies will not migrate; expect reauthentication. Keep original account-scoped outboxes and reject cross-account or stale generation uploads. Verify the gateway preserves trusted client rate limiting, OAuth state and callbacks, large streamed backup uploads (32 MiB ceiling), attachment downloads and offline practice. Worker API requests consume quota; static routing must not depend on gateway availability.
