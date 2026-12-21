---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/native-installers-retry-release-downloads.requirement.spec.md#native-installers-retry-failed-release-downloads"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native installers retry failed release downloads

## Statement

When a release asset download fails transiently, the shell and PowerShell installers shall retry a bounded number of times and complete installation from a later checksum-valid response without a user restart.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Platform reach](<../goals.md#platform-reach>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/native-installers-retry-release-downloads`.

- Supersedes `system/installability/posix-installer-retries-release-downloads`.

## Evidence

Windows PowerShell and PowerShell 7 each run the actual installer file on a Windows host against a local release server that answers server errors, a malformed manifest, or a CRLF manifest; exit status, the printed diagnostic, request counts, and readback of the install directory establish the outcome. The served artifact is a native executable that answers only --version, so product startup remains in the installed-product lane.

Process checks using example (per-change).

The actual shell installer requests an artifact and its checksum from a fixture that first returns server errors and then valid bytes; filesystem readback establishes whether installation completed.

The fixture exercises the curl-backed installer on macOS/Linux; the wget fallback shares the shell retry loop but is not separately run. To close this gap, exercise the wget fallback with the same controlled response sequence.

The examples in this file run only the shell installer. PowerShell installer evidence comes from the bound Windows end-to-end file, which the hosted Windows lane runs under Windows PowerShell 5.1 and PowerShell 7 through a completed installation; verification on macOS or Linux does not execute it. To close this gap, run the PowerShell installer examples on every host that verifies this requirement.

## Verification

- [Acceptance process checks in native-installers-retry-release-downloads.e2e.test.ts](<../../apps/cli-e2e/src/installers/native-installers-retry-release-downloads.e2e.test.ts>)
- [Additional process checks in installer-downloads.windows.e2e.test.ts](<../../apps/cli-e2e/src/windows/installer-downloads.windows.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Installability](<../quality/installability/installability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/system/installability/native-installers-retry-release-downloads.requirement.spec.md#native-installers-retry-failed-release-downloads>)
