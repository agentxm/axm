---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/compatibility/supported-platform-matrix.requirement.spec.md#every-supported-platform-and-shell-receives-release-blocking-verification"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every supported platform and shell receives release-blocking verification

## Statement

Every supported operating system and architecture shall receive release-blocking verification of the compiled binary, every supported installer shell shall receive release-blocking verification of the installed product, and Windows workspace behavior shall be verified on a real Windows runner.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

A job named in the workflow files blocks its merge or release rather than running as an advisory check.

## Supports

- [Platform reach](<../goals.md#platform-reach>)

## Rationale

A supported environment should give its users the same confidence in the outcome of an operation.

### Origin

Established as `system/compatibility/supported-platform-matrix`.

- [`system/installability/product-installs-through-supported-channels`](<system-installability-product-installs-through-supported-channels.requirement.spec-report.md>)

## Evidence

Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.

Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.

Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.

Repository checks using contract (platform-matrix).

The committed ci.yml and publish.yml workflow files are read only as a coverage check showing which supported platforms, shells, and runners the bound matrix jobs cover; the compatibility evidence itself comes from the binary, platform, and installed executions those jobs run on each platform.

**ci: binary-smoke**. Runs the compiled-binary smoke execution on every supported operating system and architecture for each canonical release commit, producing the exact binaries that release attaches.

**ci: windows-workspace**. Runs affected Windows workspace checks for pull requests and merge groups, and full lifecycle checks for canonical release commits plus scheduled or manual assurance, on a real Windows runner.

**publish: install-verify**. Runs the installer verification execution against the real release assets on every supported installer shell before the release workflow completes.

## Verification

- [Acceptance repository checks in supported-platform-matrix.test.ts](<../../scripts/supported-platform-matrix.test.ts>)
- [Additional binary checks in binary-smoke.e2e.test.ts](<../../apps/cli-e2e/src/binary-smoke.e2e.test.ts>)
- [Additional platform checks in workspace-mutation.windows.e2e.test.ts](<../../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts>)
- [Additional installed checks in install-verification.e2e.test.ts](<../../apps/cli-e2e/src/install-verification.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Compatibility](<../quality/compatibility/compatibility.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/system/compatibility/supported-platform-matrix.requirement.spec.md#every-supported-platform-and-shell-receives-release-blocking-verification>)
