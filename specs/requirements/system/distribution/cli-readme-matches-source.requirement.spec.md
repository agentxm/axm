---
type: requirement-spec
id: system_distribution_cli-readme-matches-source
verification:
  - name: "Packed artifact checks in cli-readme-matches-source.test.ts"
    source: ../../../../scripts/cli-readme-matches-source.test.ts
---

# The npm package ships the repository README for its source revision

## Statement

Every stable and preview axm.sh tarball shall contain exactly one regular package/README.md file byte-for-byte identical to the root README.md of its source commit.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `system/distribution/cli-readme-matches-source`.

## Evidence

Packed artifact checks using example (per-change).

The release validator checks real tarballs against an isolated Git history. The artifact gate checks the assembled package without publishing it.
