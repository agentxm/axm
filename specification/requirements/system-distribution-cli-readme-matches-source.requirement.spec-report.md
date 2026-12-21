---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/distribution/cli-readme-matches-source.requirement.spec.md#the-npm-package-ships-the-repository-readme-for-its-source-revision"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The npm package ships the repository README for its source revision

## Statement

Every stable and preview axm.sh tarball shall contain exactly one regular package/README.md file byte-for-byte identical to the root README.md of its source commit.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `system/distribution/cli-readme-matches-source`.

## Evidence

Packed artifact checks using example (per-change).

The release validator checks real tarballs against an isolated Git history. The artifact gate checks the assembled package without publishing it.

## Verification

- [Packed artifact checks in cli-readme-matches-source.test.ts](<../../scripts/cli-readme-matches-source.test.ts>)

---

[View source](<../../specs/requirements/system/distribution/cli-readme-matches-source.requirement.spec.md#the-npm-package-ships-the-repository-readme-for-its-source-revision>)
