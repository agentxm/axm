---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/native-installers-use-requested-version.requirement.spec.md#public-installers-install-the-requested-release-version"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Public installers install the requested release version

## Statement

When AXM_INSTALL_VERSION names an exact unprefixed major.minor.patch release without prerelease or build metadata, the public installers shall select that immutable release without latest-release discovery and shall install only an executable reporting that version.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

When AXM_INSTALL_VERSION is unset, public installers select the latest complete release from the production distribution.

## Supports

- [Platform reach](<../goals.md#platform-reach>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/native-installers-use-requested-version`.

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

- [`apps/cli/help/topics/upgrade.md`](<../../apps/cli/help/topics/upgrade.md>)

- [`apps/cli/site-content/install.sh`](<../../apps/cli/site-content/install.sh>)

- [`apps/cli/site-content/install.ps1`](<../../apps/cli/site-content/install.ps1>)

## Evidence

Process checks using example (per-change).

The actual public shell installer runs with a controlled downloader; exact and mutable release URLs return different checksum-valid executable bytes, and independent filesystem readback establishes which release was committed.

The direct cases run the shell installer on macOS/Linux. Existing PowerShell/cmd installed-product evidence verifies installation but does not discriminate immutable-version routing from latest routing; that missing URL-and-version control remains explicit. To close this gap, add the same selected-versus-newer transport control to the actual PowerShell installer and its cmd entrypoint on the supported Windows matrix.

## Open questions

What observable refusal and recovery must an invalid AXM_INSTALL_VERSION produce? The public source declares the supported value domain but does not state pre-request rejection, exact diagnostics, or preservation timing.

Are prerelease and build-metadata versions supported by the public installers? The stated unprefixed-semver domain is broader than the accepted exact-upgrade stable-version domain; do not import upgrade's restriction without a decision.

## Verification

- [Process checks in native-installers-use-requested-version.e2e.test.ts](<../../apps/cli-e2e/src/installers/native-installers-use-requested-version.e2e.test.ts>)

---

[View source](<../../specs/requirements/system/installability/native-installers-use-requested-version.requirement.spec.md#public-installers-install-the-requested-release-version>)
