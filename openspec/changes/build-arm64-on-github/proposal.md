# Publish the Dojo API on Docker Hub

## Why
A public API image can go directly from hosted CI to the cluster without a private registry copy.

## What Changes
- Publish the approved Linux ARM64 runtime after main push checks. Bind the exact manifest digest to the run.
- Keep the Docker Hub write token in the production environment and release authority on Cantor.

## Capabilities
### New Capabilities
- `hosted-image-build`: gated Linux ARM64 publication and transfer.

## Impact
Public image storage, one production secret and coordinated infrastructure admission policy. No application, schema or Worker behavior change.
