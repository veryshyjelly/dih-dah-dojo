# Proposal

## Why

The Dojo browser currently calls a second host, `dojoapi.veryshyjelly.in`. The app already uses `/api` for all account requests. It can share Cantor's gateway without sharing a browser origin or cookies with other projects.

## What Changes

- Serve the production browser's `/api` requests through the existing `dojo.veryshyjelly.in` Worker. Route only its authenticated gateway prefix to Dojo. Preserve local development and offline practice.
- **BREAKING**: Switch Better Auth's public base and both provider callbacks to the studio origin at a coordinated cutover. Existing host-only sessions can require sign-in again. Keep identities, history, generations and pending work intact.
- Stage without changing the live site. Keep the already retired direct browser endpoint closed.

## Capabilities

### New Capabilities
- `same-origin-api`: app-specific browser routing, OAuth and handover through a shared gateway.

### Modified Capabilities
None in canonical specs. Supersede only the separate API origin assumption in the pending `build-public-web-trainer` change after approved handover.

## Impact

Worker entrypoint and assets, Vite defaults, CSP, frontend CI, provider configuration, private runtime Secret, infrastructure routes and operating guides. No changes to training policy, storage schema or credentials.
