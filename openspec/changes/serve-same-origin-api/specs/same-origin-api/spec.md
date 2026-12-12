# Dojo same-origin API

## Purpose
Keep Dojo private browser state on its own origin while sharing the Cantor ingress.

## ADDED Requirements

### Requirement: Same-origin browser boundary
The hosted client SHALL use relative API URLs. The Worker SHALL route only the exact /api path and its descendants to its fixed authenticated /dojo gateway prefix. The gateway SHALL remove only this prefix. API responses SHALL NOT use shared caching or SPA fallback.

#### Scenario: Browser reads metadata
- **WHEN** the browser requests https://dojo.veryshyjelly.in/api/session with a query string
- **THEN** only Dojo receives /api/session with that query intact and the browser does not change origins

#### Scenario: Asset or client-side route
- **WHEN** a navigation outside /api has no matching asset, including /apiary
- **THEN** existing frontend navigation behavior remains in effect and no backend is contacted

#### Scenario: API failure
- **WHEN** a backend returns an error or is unavailable
- **THEN** the client receives the original API failure or an explicit non-cacheable gateway error, not index.html, and the proxy does not retry writes or use another backend

### Requirement: Per-application trust
The gateway SHALL require the designated Worker identity on /dojo routes and reject missing or wrong credentials. The proxy SHALL preserve browser origin evidence, HTTP semantics and application cookie boundaries without trusting caller-supplied routing or service credentials.

#### Scenario: Cross-project request
- **WHEN** a direct caller or a different project's Worker requests /dojo/api/session
- **THEN** access is denied before the backend receives the request

#### Scenario: Foreign-origin mutation
- **WHEN** a mutation arrives from a sibling site
- **THEN** the proxy does not replace the caller's origin with a trusted value and the mutation is rejected

#### Scenario: Credentials and redirects
- **WHEN** a response sets multiple cookies or redirects a browser
- **THEN** each application cookie retains its attributes separately, no gateway credential is exposed and no redirect is followed by the proxy

### Requirement: Learner and provider continuity
The release SHALL align Better Auth and the registered Google and GitHub callbacks with the studio origin, retain existing account bindings and protect outstanding learner work during a session change.

#### Scenario: Provider returns to the studio
- **WHEN** either provider returns a valid authorization response to /api/auth/callback/google or /api/auth/callback/github respectively
- **THEN** the Worker delivers the callback to Better Auth, not the SPA, and the original linked identity is restored with host-only secure cookies

#### Scenario: Session missing after the move
- **WHEN** a browser has only an old API-host cookie or cannot reach the API
- **THEN** local practice remains available and pending uploads stay bound to their original account and generation until safely synchronized
