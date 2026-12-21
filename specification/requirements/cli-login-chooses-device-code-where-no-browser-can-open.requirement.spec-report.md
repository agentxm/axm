---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/chooses-device-code-where-no-browser-can-open.requirement.spec.md#interactive-sign-in-chooses-the-device-code-where-no-browser-can-open"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Interactive sign-in chooses the device code where no browser can open

## Statement

When interactive sign-in names no flow and no unexpired device authorization is pending for the selected Registry, AXM shall choose device-code sign-in and say why over SSH without a display, in CI, in Codespaces, and on Linux other than WSL when none of DISPLAY, WAYLAND_DISPLAY, or BROWSER is set, and shall otherwise choose browser sign-in even when no terminal prompt is available; a BROWSER setting shall not make an SSH session without a display choose browser sign-in.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

The host operating system and WSL are read from the running process and /proc/version; the examples supply those facts directly to the selection.

## Supports

- [Platform reach](<../goals.md#platform-reach>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/chooses-device-code-where-no-browser-can-open`.

- [`packages/supporting/registry-access/src/authentication/login-strategy.ts`](<../../packages/supporting/registry-access/src/authentication/login-strategy.ts>)

- [`packages/supporting/registry-access/src/authentication/login.ts`](<../../packages/supporting/registry-access/src/authentication/login.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in chooses-device-code-where-no-browser-can-open.test.ts](<../../packages/supporting/registry-access/src/authentication/chooses-device-code-where-no-browser-can-open.test.ts>)

---

[View source](<../../specs/requirements/cli/login/chooses-device-code-where-no-browser-can-open.requirement.spec.md#interactive-sign-in-chooses-the-device-code-where-no-browser-can-open>)
