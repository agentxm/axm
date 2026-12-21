---
type: requirement-spec
id: cli_publish_preflight-admits-only-pending-versions
verification:
  - name: "Platform checks in preflight-admits-only-pending-versions.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/preflight/preflight-admits-only-pending-versions.test.ts
---

# The authoritative preflight carries only what the uploads need

## Statement

Publish shall ask the Registry to admit only the selected versions it would upload and the already published versions a publishing pack depends on, shall send no preflight when nothing remains to upload, and, when the Registry does not decide a preflight because of a retryable failure, shall report the pending versions with an exact publish command that retries only them.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

A version the Registry already has was settled as a successful skip by its presence alone, so the Registry's admission of the remaining uploads does not depend on it unless a publishing pack reads its visibility.

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/preflight-admits-only-pending-versions`.

- [`cli/publish/existing-versions-skip-before-preparation`](existing-versions-skip-before-preparation.requirement.spec.md)

- [`docs/architecture/commands/publish.md`](../../../../docs/architecture/commands/publish.md)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files; a controlled HTTP port stands for the Registry so the preflight request itself is observed.
