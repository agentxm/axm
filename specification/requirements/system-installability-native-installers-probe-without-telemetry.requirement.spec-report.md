---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/native-installers-probe-without-telemetry.requirement.spec.md#installer-owned-version-probes-disable-telemetry-only-in-their-children"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Installer-owned version probes disable telemetry only in their children

## Statement

Every installer-owned AXM version probe shall receive AXM_TELEMETRY=0, including downloaded, existing, installed and PATH-resolved executables, and the installer shall preserve the caller's telemetry environment, including on probe failure.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/native-installers-probe-without-telemetry`.

## Evidence

PowerShell's parser loads the actual installer probe helper, which invokes a native fixture executable recording its environment; the caller's absent, empty and set values are compared after a failing probe. Full PowerShell/cmd installation remains in the installed-product lane.

Process checks using example (per-change).

The public installer executes version-answering programs that record their child environment against a loopback artifact server.

## Verification

- [Acceptance process checks in native-installers-probe-without-telemetry.e2e.test.ts](<../../apps/cli-e2e/src/installers/native-installers-probe-without-telemetry.e2e.test.ts>)
- [Additional process checks in installer-probe.windows.e2e.test.ts](<../../apps/cli-e2e/src/windows/installer-probe.windows.e2e.test.ts>)

---

[View source](<../../specs/requirements/system/installability/native-installers-probe-without-telemetry.requirement.spec.md#installer-owned-version-probes-disable-telemetry-only-in-their-children>)
