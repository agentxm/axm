---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/latest-uses-production-distribution.requirement.spec.md#latest-upgrade-uses-the-production-release-distribution"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Latest upgrade uses the production release distribution

## Statement

An upgrade without an exact version shall resolve and validate the stable version from one bounded request to the production release origin, derive immutable binary and checksum URLs from that version, and require no GitHub availability or package-manager publication state for release selection. DNS, connection, and TLS transport failures shall report network, while the bounded release-discovery deadline shall report timeout.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

The release workflow updates latest.txt only after verifying the complete immutable release.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/latest-uses-production-distribution`.

- Supersedes `cli/upgrade/latest-uses-github-release`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in latest-uses-production-distribution.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/releases/latest-uses-production-distribution.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/latest-uses-production-distribution.requirement.spec.md#latest-upgrade-uses-the-production-release-distribution>)
