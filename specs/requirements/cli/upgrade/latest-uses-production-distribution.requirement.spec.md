---
type: requirement-spec
id: cli_upgrade_latest-uses-production-distribution
verification:
  - name: "Memory checks in latest-uses-production-distribution.test.ts"
    source: ../../../../packages/supporting/cli-maintenance/src/self-update/adapters/releases/latest-uses-production-distribution.test.ts
---

# Latest upgrade uses the production release distribution

## Statement

An upgrade without an exact version shall resolve and validate the stable version from one bounded request to the production release origin, derive immutable binary and checksum URLs from that version, and require no GitHub availability or package-manager publication state for release selection. DNS, connection, and TLS transport failures shall report network, while the bounded release-discovery deadline shall report timeout.

## Applies to

**Targets:** [CLI Maintenance](../../../../packages/supporting/cli-maintenance/specs/cli-maintenance.component.spec.md)

The release workflow updates latest.txt only after verifying the complete immutable release.

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/latest-uses-production-distribution`.

- Supersedes `cli/upgrade/latest-uses-github-release`.

## Evidence

Memory checks using example (per-change).
