---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/native-installers-explain-shell-access.requirement.spec.md#native-installers-explain-how-to-invoke-the-installed-executable"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native installers explain how to invoke the installed executable

## Statement

When PATH does not select the newly installed AXM executable, the native installer shall print commands appropriate to its shell for adding the resolved installation directory to PATH and verifying that executable through its absolute path.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Platform reach](<../goals.md#platform-reach>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/native-installers-explain-shell-access`.

- [`setup.md`](<../../apps/cli/site-content/setup.md>)

- [`apps/cli/site-content/docs/quickstart.md`](<../../apps/cli/site-content/docs/quickstart.md>)

- [`apps/cli-e2e/src/install-verification.e2e.test.ts`](<../../apps/cli-e2e/src/install-verification.e2e.test.ts>)

## Evidence

Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.

Process checks using example (per-change).

The primary examples execute the actual shell installer and then execute its printed commands against a version-answering fixture; bound installed evidence exercises the commands with real AXM on each supported installer shell.

Primary examples exercise POSIX shell commands with a version-answering fixture, not AXM functionality. PowerShell and cmd command behavior remains in the existing real Windows installed-product matrix. To close this gap, retain successful installed-boundary execution of the printed commands against real AXM for every supported shell.

## Open questions

Must native installers preserve existing shell profile files and persistent user PATH, leaving those edits to explicit user action? The current profile-preservation witness does not itself establish that obligation.

## Verification

- [Acceptance process checks in native-installers-explain-shell-access.e2e.test.ts](<../../apps/cli-e2e/src/installers/native-installers-explain-shell-access.e2e.test.ts>)
- [Additional installed checks in install-verification.e2e.test.ts](<../../apps/cli-e2e/src/install-verification.e2e.test.ts>)

---

[View source](<../../specs/requirements/system/installability/native-installers-explain-shell-access.requirement.spec.md#native-installers-explain-how-to-invoke-the-installed-executable>)
