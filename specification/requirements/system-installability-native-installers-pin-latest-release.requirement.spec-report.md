---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/native-installers-pin-latest-release.requirement.spec.md#public-installers-pin-the-latest-complete-release"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Public installers pin the latest complete release

## Statement

When AXM_INSTALL_VERSION is unset, public installers shall resolve the production distribution's latest stable version once and install its immutable checksum-verified executable without querying GitHub.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Platform reach](<../goals.md#platform-reach>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/native-installers-pin-latest-release`.

## Evidence

Process checks using example (per-change).

Runs the actual shell installer with a controlled downloader and independently reads the committed executable.

These controlled URL-selection cases run on macOS/Linux; PowerShell and cmd retain their existing Windows installed-product coverage without controlled latest-pointer selection. To close this gap, run the same pointer-and-version control through the Windows installers.

## Verification

- [Process checks in native-installers-pin-latest-release.e2e.test.ts](<../../apps/cli-e2e/src/installers/native-installers-pin-latest-release.e2e.test.ts>)

---

[View source](<../../specs/requirements/system/installability/native-installers-pin-latest-release.requirement.spec.md#public-installers-pin-the-latest-complete-release>)
