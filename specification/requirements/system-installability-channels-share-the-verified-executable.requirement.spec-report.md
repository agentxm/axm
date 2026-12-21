---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/channels-share-the-verified-executable.requirement.spec.md#installation-channels-deliver-one-verified-executable-per-version-and-target"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Installation channels deliver one verified executable per version and target

## Statement

For each supported release target the native installers, Homebrew where supported and the exact-version optional package selected by axm.sh shall deliver the same verified executable bytes, with the npm launcher preserving process input, output and termination and refusing unsupported or incomplete installations before running AXM.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Platform reach](<../goals.md#platform-reach>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/channels-share-the-verified-executable`.

- [`system/installability/product-installs-through-supported-channels`](<system-installability-product-installs-through-supported-channels.requirement.spec-report.md>)

## Evidence

Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.

The compiled platform artifact runs through the built launcher in an isolated package layout. A controlled process independently observes argument, input and interruption behavior.

Repository checks using contract, example (per-change).

The package selectors, dependency ordering and producer records are checked against the declared release inventory. Bound binary and installed executions verify process behavior and installed digests.

## Verification

- [Acceptance repository checks in channels-share-the-verified-executable.test.ts](<../../scripts/channels-share-the-verified-executable.test.ts>)
- [Additional binary checks in binary-launcher.e2e.test.ts](<../../apps/cli-e2e/src/binary-launcher.e2e.test.ts>)
- [Additional installed checks in install-verification.e2e.test.ts](<../../apps/cli-e2e/src/install-verification.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Installability](<../quality/installability/installability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/system/installability/channels-share-the-verified-executable.requirement.spec.md#installation-channels-deliver-one-verified-executable-per-version-and-target>)
