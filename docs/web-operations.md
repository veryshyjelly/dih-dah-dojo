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
and checks the PostgreSQL driver and offline SQLite reader. The running API uses
only PostgreSQL. Keep the Rust and wasm-bindgen versions aligned with CI.
Local development binds `127.0.0.1`. Production binds `DOJO_BIND=0.0.0.0` on
port 8787, with a read-only root and writable `/tmp`. Never expose a host port.

Use a Dojo-only runtime Secret for `DATABASE_URL` pointing at a dedicated
PostgreSQL database and role, both HTTPS origins, the **original** `AUTH_SECRET`,
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID` and
`GITHUB_CLIENT_SECRET`. Never put them in Git, build arguments or client variables.
Permit the API to reach only the intended database service on TCP 5432 in
addition to existing provider and DNS egress. Deny access to other applications’
databases. Do not grant the application cluster administration or role creation.

## Releases and rollback

Before a production upgrade, back up the database and rehearse on a copy. Run
`node server-dist/schema.mjs` once from the target image using the dedicated
migration role and `DATABASE_URL`. This prepares Better Auth and Dojo tables;
it does **not** perform the SQLite import or certify a database. Production
startup verifies the schema without running DDL. Keep automatic schema creation
for local HTTP development only. Deploy API and browser together; older tabs
must refresh before reset, deletion, restore or paginated reads. Roll back to a
compatible API/browser pair; never point it at a stale data copy.

Use `/live` for process liveness, `/ready` for PostgreSQL and WASM readiness,
and `/health` for the existing DB/provider check. Monitor structured request
latencies, statuses, database waiters, evaluation queue depth, slow lock and
worker events. A busy evaluator or lock timeout returns 503 with Retry-After;
retain pending data. Database lock, statement and idle transaction limits are
3, 15 and 30 seconds respectively. Worker evaluation is limited to 15 seconds;
allow at least 30 seconds for process shutdown.

## SQLite handover (operator only)

1. Pause automatic backend promotion. Review the workflow and Dockerfile hashes,
   verified ARM64 image digest, persistent storage and network policies. Provision
   an empty UTF-8 database owned by the Dojo login. Do not use another app's DB.
2. Rehearse on a separate empty database. Create a consistent SQLite snapshot via
   the online backup API, not a main-file copy of a WAL database. Keep the snapshot
   and the original volume private; both contain session and OAuth credentials.
   Mount the frozen snapshot read-only in a private one-shot job, supply the target
   `DATABASE_URL` via Secret, and run from the new API image:

   ```sh
   node server-dist/migrate.mjs /snapshot/dojo.sqlite
   ```

   The importer verifies integrity and foreign keys, requires the exact eight
   source tables, refuses existing data, and verifies each inserted value and
   count. It preserves auth timestamps, binary packets, block high water marks and
   language cursors. Schema creation can leave empty tables after failure; only
   a successful copy commits `dojo_cutover` alongside the data. Never set that
   marker manually. Account `.cwweb` exports do not contain login data.
3. For final handover block ingress and stop the old writer and automatic restart.
   Take a **new** consistent snapshot including committed WAL data. Repeat the
   import against a fresh final database, verify totals and provider links, and
   keep the source PVC. Replace the API image and configuration as a single
   reviewed release. Start only one writer. No runtime SQLite mount is required.
4. Validate `/health`, `/api/session`, both provider callbacks and an existing
   signed browser session. Confirm the same training history, account export and
   retry deduplication before restoring normal service. Record the verified Git
   revision and digest in Cantor's release journal before resuming automation.
5. Before any new writes, stop the replacement before a coordinated rollback to
   the original volume. After any PostgreSQL writes, fence both sides and reconcile
   latest state first. Never automatically restart SQLite from an old release.

The service no longer writes rotating SQLite files. Use a controlled PostgreSQL
checkpoint for maintenance; this release does not install scheduled backups.

### Public API images

After tests, the upstream `main` push builds the API on native Linux ARM64 and
publishes it to [Docker Hub](https://hub.docker.com/r/veryshyjelly/dih_dah_dojo).
This is the API only, not the Cloudflare Worker or a database snapshot. Use a
Docker Hub access token for `veryshyjelly` with Read & Write (not Delete):

```sh
gh secret set DOCKERHUB_TOKEN --repo veryshyjelly/dih-dah-dojo --env production
```

Supply it only at the prompt. The protected environment is restricted to main.
Neither PRs nor manual frontend dispatches publish images. Retry a failed publish
by rerunning the latest main push. Tags use `git-<sha>-<run-id>-<attempt>`;
they identify builds, not production releases. There is no `latest` dependency.
Use the successful `Docker Hub sha256:…` job's digest to pull:

```sh
docker pull --platform linux/arm64 "docker.io/veryshyjelly/dih_dah_dojo@$DIGEST"
```

Review workflow and Dockerfile checksums with the corresponding Cantor build
policy. Cantor verifies the main run, image digest, platform and revision, then
applies its existing source and rollout checks. Publication alone never upgrades
Kubernetes. Keep active and rollback digests available. No registry push token
belongs on the cluster.

### Coordinating a contract change

Main pushes that change `web/server/app.ts` build and test both artifacts but
hold automatic Cloudflare publication. After the reviewed API rollout, verify
`/ready` internally and `/api/session` through the Worker. Confirm main still
matches the admitted revision, then dispatch **Frontend** on main and check
its public smoke test. For a coupled protocol change outside `app.ts`, plan
an explicit hold before merging; this path check cannot infer compatibility.
