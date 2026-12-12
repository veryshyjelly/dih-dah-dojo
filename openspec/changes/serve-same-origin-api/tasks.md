# Tasks

## 1. Private preparation

- [x] 1.1 Gate automatic frontend promotion and review the pending origin requirement, secret ownership, compatibility window and rollback with the operator. Keep current production routes intact during development.
- [ ] 1.2 Pin and validate the shared internal gateway, app-scoped Access credentials and HTTPRoute in infrastructure. Test exact rewrites, no direct or cross-app access, namespace restrictions, unmatched paths and preservation of unrelated tunnel routes.
- [ ] 1.3 Implement selective Worker routing, relative production URLs and local overrides. Test API root, deep paths, query strings, uploads, error status, no caching or write retries, origin rejection, separate cookies, redirects, credential stripping and static navigation under Wrangler.
- [ ] 1.4 Update build settings, CSP, CI, OAuth and operations guides. Run existing Node and browser tests, build and Worker dry run. Verify backup limits, downloads, offline outbox separation and retry idempotency.

## 2. Operator-controlled handover

- [ ] 2.1 Confirm final SQLite integrity, single writer and shared gateway readiness. Record rollback URLs and Worker versions; explicitly schedule Google and GitHub callback changes with the operator and drain in-flight logins.
- [ ] 2.2 Promote provider, runtime and Worker configuration together after approval. Check /api/session JSON, both sign-ins, logout, existing learner history, pending uploads and offline navigation. Keep direct access disabled.
