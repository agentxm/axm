---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/source-resolution/locator-grammar-is-stable.requirement.spec.md#hosted-git-syntax-expands-to-self-describing-git-locators"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Hosted Git syntax expands to self-describing Git locators

## Statement

Hosted Git shorthand and browser URLs shall expand to one self-describing Git locator; HTTPS, SSH, Git, and SCP clone addresses shall require no host configuration; registry aliases alone shall remain configured sources.

A `package:<type>/<dependency-key>//<directory>` locator shall identify one logical directory through the adapter registered for the Package URL type. The explicit directory `.` selects its root. A malformed selection shall fail without fallback. A Registry called `package` may still qualify a Registry extension such as `package:@acme/skills/review`.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `source-resolution/locator-grammar-is-stable`.

## Evidence

Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.

Memory checks using decision-table, property, example (per-change).

This grammar specification proves expansion and classification without contacting a Git remote. To close this gap, the CLI end-to-end suite exercises each transport against controlled Git remotes.

## Verification

- [Acceptance memory checks in locator-grammar-is-stable.test.ts](<../../packages/core/workspace-kernel/src/sources/locator-grammar-is-stable.test.ts>)
- [Additional process checks in http-registry.e2e.test.ts](<../../apps/cli-e2e/src/http-registry.e2e.test.ts>)

---

[View source](<../../specs/requirements/source-resolution/locator-grammar-is-stable.requirement.spec.md#hosted-git-syntax-expands-to-self-describing-git-locators>)
