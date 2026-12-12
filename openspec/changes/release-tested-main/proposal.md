# Release tested main

## Why
The same-origin production cutover is complete. Replace per-release operator dispatch with approval at merge, after mandatory checks.

## What Changes
A protected main merge approves a frontend release for changed web inputs. Keep a manual retry, stale-head refusal, and smoke tests. Backend promotion is a separate verified, digest-only operation on the private host, with data changes held for review.

## Capabilities
### New Capabilities
- `protected-main-release`: approval at merge and conditional Worker publication.

## Impact
GitHub Actions and existing Worker deployment credentials. No changes to OAuth, routes, state, runtime behavior or DNS. Frontend/API compatibility must span both versions during rollout.
