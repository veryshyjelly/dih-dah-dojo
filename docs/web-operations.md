# Web operations

## Same-origin handover (staged)

The operator retired the original public API endpoints before cutover. Do not
recreate a direct route to the old writer. Only `api.veryshyjelly.in` should point
to the shared tunnel once its protected path rules are ready. Require
Cloudflare Access Service Auth restricted to this project's token on `/dojo`
and descendants. Store `GATEWAY_CLIENT_ID` and `GATEWAY_CLIENT_SECRET` only in
the corresponding Worker secret bindings. Never use a shared token or client build variable.

The gateway must remove `/dojo` only, strip Access credentials, and set the
response header `X-Cantor-App: dojo`. Test valid, missing and wrong tokens,
path boundaries and static fallback before manual dispatch on main. A missing
binding causes 503; an absent or different route marker causes 502. Check that
neither the response nor logs expose credentials or private callback parameters.

Set `APP_ORIGIN` and `API_ORIGIN` to `https://dojo.veryshyjelly.in`
together at cutover only. Follow [OAuth handover](web-oauth.md#same-origin-handover-not-active-until-promotion).
Verify both providers on `/api/session`, the same learner and pending block retries.
Users may need to sign in again. Retain old releases and provider values
through acceptance. Roll back routing and Worker versions against the authoritative
database only; never start a stale writer.

## Image and configuration

Build from the repository root (`docker build --platform linux/arm64 -t dojo-api .`).
The build compiles the locked Rust WASM engine, bundles the Node server and worker,
and checks native SQLite. Keep the Rust and wasm-bindgen versions aligned with CI.
Local development still binds `127.0.0.1`. The container uses `DOJO_BIND=0.0.0.0`,
port 8787, a read-only root, writable `/tmp` and a writable `/data` claim owned by
UID/GID 1000. Do not expose it via host ports or a public load balancer.

Provision a separate runtime Secret with only `APP_ORIGIN`, `API_ORIGIN` (the same
HTTPS studio origin, no trailing slashes), the **original** `AUTH_SECRET`, and
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`.
Never import old filesystem paths, overrides, or secrets into the build or Git.
Keep `/data/dojo.sqlite` and its WAL on the same local filesystem. The service
refuses a missing database, missing core tables or incomplete provider settings.
It does not authenticate the contents of a restored database: verify it separately.

## Releases and rollback

1. Review the Dockerfile hash and tracked build inputs in private infrastructure.
   A successful main push workflow qualifies a Zot candidate, not a deployment.
   Promote an immutable digest through the scoped Helm diff and apply process.
2. Rehearse a consistent SQLite restore on a private claim. Check `PRAGMA integrity_check`,
   `PRAGMA foreign_key_check`, provider links, profile generations, block and language
   counts against the source. Check `/health`, unauthenticated rejection and exact
   origin handling. Do not route public requests to the rehearsal.
3. At approved handover, stop the original writer and its automatic restart, take
   a final consistent SQLite snapshot including committed WAL data (SQLite backup API,
   not a live main-file copy), repeat verification and start one replacement only.
   Keep the original state private and intact. Use Recreate, not rolling updates.
4. Allow only the gateway to call the API and DNS plus outbound provider HTTPS.
   Verify actual isolation. Test the authenticated gateway path. Confirm
   `/health` reports both providers, a valid existing session sees the same account,
   fresh Google and GitHub sign-ins work and a retried block advances progress once.
5. Before new writes, stop the replacement before any operator-approved return to the original system.
   After writes, fence both sides and reconcile the latest database and schema first.
   Never resume a stale copy. Preserve browser outboxes and reset generations.

## Local snapshots

The existing service checks hourly and at startup for the UTC day's SQLite snapshot
in `/data/backups`, retaining 14 daily files. These contain credentials and learner
history. Keep them private; same-volume snapshots cannot protect against disk loss.
No external backup schedule is installed. Account exports are not database restores.
