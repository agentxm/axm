---
type: requirement-spec
id: cli_verify_is-read-only
verification:
  - name: "Process checks in verify-is-read-only.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/verify-is-read-only.e2e.test.ts
---

# Release verification reads the Registry without changing any state

## Statement

Verify shall send only Registry selection, content admission and archive download requests, and shall not upload, preview or settle a publication, change Registry lifecycle state, or write workspace content, settings, lockfile or native agent state.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

Startup update checks and telemetry are disabled in this isolated fixture; their separately owned delivery does not read the Registry on behalf of verify.

The local archive cache may receive a verified copy; it is reusable acquisition state, not workspace, settings or Registry state.

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

An unsuccessful check must be distinguishable from a verified result before a caller can rely on it.

### Origin

Established as `cli/verify/is-read-only`.

- [`docs/architecture/commands/overview.md`](../../../../docs/architecture/commands/overview.md)

## Evidence

Process checks using example (per-change).

Separate CLI processes verify releases from a native workspace while an independent HTTP Registry journals every request and keeps its stored versions, and protected-state snapshots detect workspace, settings and credential writes.
