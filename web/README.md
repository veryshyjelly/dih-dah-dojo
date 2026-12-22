# The web studio

The public studio is at https://dojo.veryshyjelly.in. The new Worker serves the API under `/api` on that same host after cutover. Static assets contain no
server functions, credentials, or account database. Public listening tools and the
five-sound demo work without sign-in. Guided training requires an account.

The home signal player uses the same renderer and reference patterns as the
sound library. Select one of seven samples and a speed (10–30 WPM), then press
Play. The preview is unscored and does not change saved speed settings. Its
visual sweep illustrates relative timing, not measured audio output latency.

The first lesson introduces K and M at 20 WPM. Hear both or skip the examples
before the guest round. With examples, this is assisted practice, not a test
of independent retention. Guests can repeat without writing guided progress.
See [practice selection and verification](../docs/policy.md) for the v1.3
sampling change. Rebuild WASM for **both** server and browser. Roll out the
server first: earlier servers do not understand the v1.3 policy tag or the
appended replay-finish event. Previously valid v1.2 packets remain readable.

## Practice paths

- **Practice → Today’s plan** uses the current keyboard or touch profile. It moves completed guided blocks to the end until the next local day. Due recognition comes before the selected focus among unfinished blocks. Focus is a session choice, not a new saved preference.
- **Tell two sounds apart** suggests introduced pairs. A recorded substitution needs at least three occurrences. The manual round shuffles ten of each; it is practice, not a proficiency test.
- **Words → Phrases & messages → Head copy** starts with unscored reflection and moves to one detail with choices, then a longer message without choices. Select any step. Material stays within the chosen repertoire; expanding it is explicit. Custom rounds remain available.
- **Callsigns → Find the calling station** offers a simulated reply and RST after feedback. This rehearsal is local and unscored; there is no transmission. Optional operator rotation changes pitch and character speed, not the stored sound preferences. Timing is saved with the original call, not the tone or rehearsal.
- **Progress → Delayed recall** compares first eligible recognition attempts on matched sounds. See the [study proposal](../docs/retention-study.md) for what would be needed to measure a training effect.

## Develop

Use Rust 1.94+, Node 22.23+ and the committed lockfiles. Install the Rust WASM
target and the matching `wasm-bindgen-cli` version from `crates/dojo-wasm/Cargo.toml`.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
cd web
npm ci
./scripts/build-wasm.sh
cp .env.example .env.local
npm run dev
```

Run the API separately with the variables in `.env.example` exported into its
environment, then `npm run dev:api`. The API reads environment variables; it does
not automatically load Vite's `.env.local`. Keep all secrets out of `VITE_*` values.
Use PostgreSQL 18.6 and a dedicated Dojo login/database for `DATABASE_URL`.
Tests and the workload require `TEST_DATABASE_URL` pointing to a separate local
`dojo_test` database with a test-only `CREATEDB` user. Test databases are unique
and removed on completion. Never give the production login `CREATEDB`.
OAuth provider credentials are optional locally; unavailable providers are disabled.

```sh
npm run build
npm test
npx playwright install chromium firefox webkit
npm run test:browser
node --import tsx scripts/measure-workload.ts
```

Browser checks expect the studio on `127.0.0.1:5173` and local API on port 8787.
Account browser fixtures are confined to tests and run real Rust checkpoint and
packet evaluation. Production has no test-session or authentication bypass.
The workload uses a disposable PostgreSQL database, synthetic users and records, real muted
browser audio, 10 typing events/second, and concurrent scoring/storage. Set
`DOJO_MEASURE_SECONDS` (10–1800), `DOJO_MEASURE_ORIGIN`, and `DOJO_MEASURE_REPORT`
to customize it. Its software measurements do not certify physical timing.

## Frontend CI and releases

The [Frontend workflow](../.github/workflows/frontend.yml) builds WebAssembly,
runs the web tests and validates the static bundle on pull requests targeting
`main`. Protected main merges publish changed frontend inputs. For manual retry use **Actions → Frontend → Run workflow**
on `main` to publish the tested frontend and proxy. The smoke check covers the
homepage, `/words` and the provider JSON from `/api/session`.

GitHub's `production` environment is restricted to `main`. It uses the
`CLOUDFLARE_ACCOUNT_ID` environment variable and the `CLOUDFLARE_API_TOKEN`
environment secret. Create the token with Cloudflare's **Edit Cloudflare Workers**
template, scoped to the Dojo account and the `veryshyjelly.in` zone.
See [Cloudflare's GitHub Actions setup](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).

The API has a [separate release process](../docs/web-operations.md#releases-and-rollback)
for the Kubernetes origin.

### Manual frontend release

```sh
./scripts/build-wasm.sh
npm run build
npx wrangler deploy --dry-run
```

`wrangler.jsonc` sends `/api` and `/api/*` through `worker.mjs`. Other routes
keep static assets and SPA fallback. Test with `node --test worker.test.mjs`.
Never store a gateway credential in a Vite variable.

See [operations](../docs/web-operations.md), [OAuth setup](../docs/web-oauth.md),
and [verification](../docs/web-verification.md).

The header theme toggle follows the device initially and remembers a browser-local
choice. See [appearance and source publication](../docs/web-appearance.md).

Words contains individual-word practice and **Phrases & Messages**. The latter
uses original controlled material for connected copying, after-listening detail
recall, and unscored listening reflection, with distinct progress for each task.
Guest activity stays in browser storage; signed-in activity uses `/api/language`
and never updates guided training targets. See
[message contracts](../docs/message-training.md) and
[verification](../docs/connected-listening-verification.md).

Earlier stories remain at `/stories` with their original text and saved places;
`/progress?mode=stories` opens archived activity. The existing CC0 assets
`assets/words.tsv` and `assets/stories.tsv`, legacy packets and backup frames stay
compatible. [Earlier implementation evidence](../docs/word-story-verification.md)
describes the original persistence format and hardware limitations.
