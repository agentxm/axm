---
type: requirement-spec
id: system_installability_channels-share-the-verified-executable
quality_attributes: [installability]
verification:
  - name: "Acceptance repository checks in channels-share-the-verified-executable.test.ts"
    source: ../../../../scripts/channels-share-the-verified-executable.test.ts
  - name: "Additional binary checks in binary-launcher.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/binary-launcher.e2e.test.ts
  - name: "Additional installed checks in install-verification.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/install-verification.e2e.test.ts
---

# Installation channels deliver one verified executable per version and target

## Statement

For each supported release target the native installers, Homebrew where supported and the exact-version optional package selected by axm.sh shall deliver the same verified executable bytes, with the npm launcher preserving process input, output and termination and refusing unsupported or incomplete installations before running AXM.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Platform reach](../../../axm.system.spec.md#platform-reach)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/channels-share-the-verified-executable`.

- [`system/installability/product-installs-through-supported-channels`](product-installs-through-supported-channels.requirement.spec.md)

## Evidence

Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.

The compiled platform artifact runs through the built launcher in an isolated package layout. A controlled process independently observes argument, input and interruption behavior.

Repository checks using contract, example (per-change).

The package selectors, dependency ordering and producer records are checked against the declared release inventory. Bound binary and installed executions verify process behavior and installed digests.
