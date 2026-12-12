## Context
The previous operator-only frontend gate protected a one-time cutover. The operator now approves tested merges instead.

## Goals / Non-Goals
Publish only from verified main. Keep pull requests credential-free and never expose the private registry. No coupled database, storage or routing updates.

## Decisions
Use change detection in the tested workflow, not path filters on required checks. Keep deployment behind successful jobs with a fresh main SHA check and existing production smoke tests. Use the established main-only manual action to retry a failed release.

## Risks / Trade-offs
Workers and Kubernetes are not atomic. Keep API changes backward-compatible. On failed health verification investigate before rerunning or reverting through a tested PR. Database and provider changes require explicit review.
