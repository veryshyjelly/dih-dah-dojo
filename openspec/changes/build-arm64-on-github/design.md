## Context
The Dojo API is public. Its first hosted build handed a short-lived OCI archive to a private registry. Docker Hub now serves the reviewed image directly.

## Goals / Non-Goals
Keep native ARM64 builds, explicit inputs, the approved Dockerfile and separate release checks. Do not publish the Worker, account data or credentials, or give CI cluster access.

## Decisions
Export the revision-labelled image locally on the runner. Authenticate only in the protected publication step, preserve the manifest digest and verify anonymous access by digest. A separate job exposes that digest through the successful main push's Jobs API. Cantor verifies provenance before considering the pinned image; it never deploys by tag.

## Risks / Trade-offs
Public layers must contain only distributable runtime files. Retain rollback images. Hub outages or anonymous rate limits may delay new pulls. Retry the latest main push on publication failure without building on the host.
