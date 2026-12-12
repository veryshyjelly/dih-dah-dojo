## Context
The original application relies on synchronous SQLite operations surrounding asynchronous engine calls. The web backup format is not a database backup: it omits login records.

## Goals / Non-Goals
Keep OAuth identity, sessions, exact packets and ordered cursors. Do not grant access to other app databases, change DNS, merge user IDs or use dual writes.

## Decisions
Use a bounded node-postgres pool shared with Better Auth. Serialize mutations per account on the epoch row in a dedicated client transaction; check epoch and revision again after work outside the lock. Use bytea for binary state and explicit identity sequences for history and language. Copy the frozen SQLite snapshot to a prepared empty database in one transaction, convert auth timestamps/booleans and compare readback before marking it ready. Keep a separate owner-controlled rollback checkpoint.

## Risks / Trade-offs
Require a fresh final source snapshot with writers offline. Never resume a stale SQLite writer after PostgreSQL writes. Retain the original volume; replace local SQLite-specific snapshot scheduling with operator-controlled database recovery. Keep browser exports independent.
