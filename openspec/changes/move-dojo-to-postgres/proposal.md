# Move Dojo account storage to PostgreSQL

## Why
Share the Cantor database service without sharing roles or changing accounts, practice behavior, authentication, history, cursors, or the browser backup format.

## What Changes
Replace SQLite runtime and file snapshots with a dedicated PostgreSQL database. Provide a one-way, offline, read-only SQLite importer, verify every row and refuse implicit empty production installs. Keep the old volume for recovery.

## Capabilities
### New Capabilities
- `postgres-account-storage`: PostgreSQL persistence and controlled migration.

## Impact
Server SQL, tests, CI, deployment and data operations; no scoring or browser protocol changes. Production switch requires quiescence, verified import and operator review, not automatic image promotion.
