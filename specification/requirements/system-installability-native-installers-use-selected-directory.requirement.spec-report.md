---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/native-installers-use-selected-directory.requirement.spec.md#native-installers-use-the-selected-destination-directory"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native installers use the selected destination directory

## Statement

When AXM_INSTALL_DIR selects an absolute directory, AXM's bash, PowerShell, and cmd installers shall install the executable in that directory.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Platform reach](<../goals.md#platform-reach>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/native-installers-use-selected-directory`.

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

- [`apps/cli-e2e/src/install-verification.e2e.test.ts`](<../../apps/cli-e2e/src/install-verification.e2e.test.ts>)

## Evidence

Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.

Process checks using example (per-change).

The primary example executes the actual shell installer against a local download fixture and observes the installed bytes; the existing installed-product suite binds real AXM execution for every supported installer shell.

The primary macOS/Linux example installs a version-answering fixture and does not establish AXM startup or Windows installer behavior. Those observations remain in the bound real-binary installed suite and its Windows shell matrix. To close this gap, retain successful real AXM installation evidence for the selected directory on every supported installer shell and platform.

## Verification

- [Acceptance process checks in native-installers-use-selected-directory.e2e.test.ts](<../../apps/cli-e2e/src/installers/native-installers-use-selected-directory.e2e.test.ts>)
- [Additional installed checks in install-verification.e2e.test.ts](<../../apps/cli-e2e/src/install-verification.e2e.test.ts>)

---

[View source](<../../specs/requirements/system/installability/native-installers-use-selected-directory.requirement.spec.md#native-installers-use-the-selected-destination-directory>)
