---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/product-installs-through-supported-channels.requirement.spec.md#axm-installs-through-its-supported-channels-with-integrity-verification"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# AXM installs through its supported channels with integrity verification

## Statement

AXM shall install through its supported bash, PowerShell, and cmd installers, each verifying artifact integrity by checksum.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Platform reach](<../goals.md#platform-reach>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/product-installs-through-supported-channels`.

## Evidence

Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.

Process checks using example (per-change).

Primary examples execute the actual shell installer with matching and mismatching download bytes. Bound installed-product evidence executes every supported installer shell with real AXM, including checksum rejection on Windows.

Primary examples use a version-answering fixture on macOS/Linux, proving installer acceptance and refusal without claiming AXM functionality. Real AXM startup and PowerShell/cmd behavior require the complementary installed-product matrix. To close this gap, retain successful real AXM installation and checksum rejection evidence for every supported installer shell and platform.

## Open questions

Must a direct native installer preserve an existing working executable when download verification fails? Existing process observations support that behavior, but this installation requirement only states installation with checksum verification; cli/upgrade/verifies-download-before-replacement separately owns the CLI upgrade promise.

## Verification

- [Acceptance process checks in product-installs-through-supported-channels.e2e.test.ts](<../../apps/cli-e2e/src/installers/product-installs-through-supported-channels.e2e.test.ts>)
- [Additional installed checks in install-verification.e2e.test.ts](<../../apps/cli-e2e/src/install-verification.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Installability](<../quality/installability/installability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/system/installability/product-installs-through-supported-channels.requirement.spec.md#axm-installs-through-its-supported-channels-with-integrity-verification>)
