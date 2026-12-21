---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/installability/native-installers-refuse-malformed-checksum-manifests.requirement.spec.md#native-installers-refuse-a-malformed-checksum-manifest"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native installers refuse a malformed checksum manifest

## Statement

When any entry of the release checksum manifest is malformed, the shell and PowerShell installers shall refuse installation without creating or replacing the installed executable, even when the selected artifact's own entry is valid.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A first-time user depends on the installer before they can ask AXM for help.

### Origin

Established as `system/installability/native-installers-refuse-malformed-checksum-manifests`.

## Evidence

Windows PowerShell and PowerShell 7 each run the actual installer file on a Windows host against a local release server that answers server errors, a malformed manifest, or a CRLF manifest; exit status, the printed diagnostic, request counts, and readback of the install directory establish the outcome. The served artifact is a native executable that answers only --version, so product startup remains in the installed-product lane.

Process checks using example (per-change).

The actual shell installer downloads checksum-valid artifact bytes and a manifest whose other entry is not a digest; its exit status, diagnostic, and filesystem readback establish whether installation was refused.

The examples in this file run only the shell installer. PowerShell installer evidence comes from the bound Windows end-to-end file, which the hosted Windows lane runs under Windows PowerShell 5.1 and PowerShell 7 against malformed manifests and a CRLF manifest; verification on macOS or Linux does not execute it. To close this gap, run the PowerShell installer examples on every host that verifies this requirement.

## Verification

- [Acceptance process checks in native-installers-refuse-malformed-checksum-manifests.e2e.test.ts](<../../apps/cli-e2e/src/installers/native-installers-refuse-malformed-checksum-manifests.e2e.test.ts>)
- [Additional process checks in installer-downloads.windows.e2e.test.ts](<../../apps/cli-e2e/src/windows/installer-downloads.windows.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Installability](<../quality/installability/installability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/system/installability/native-installers-refuse-malformed-checksum-manifests.requirement.spec.md#native-installers-refuse-a-malformed-checksum-manifest>)
