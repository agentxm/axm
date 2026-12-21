---
generated_by: dotspec
---
[AXM](<../../axm.system.spec-report.md>) › [Registry Protocol](<registry-protocol.component.spec-report.md>)

# Requirements

- [Exact content admission binds each allowance to the submitted content](<../../requirements/registry-exact-content-preserves-authority.requirement.spec-report.md>) — AXM shall accept an exact-content admission response only when every submitted caller key has exactly one outcome and every allowance echoes the submitted extension identity, publisher binding, version, and integrity, without treating selection evidence or a …
- [Publication sets support bounded catalogs of up to 200 candidates](<../../requirements/registry-publication-sets-support-bounded-catalogs.requirement.spec-report.md>) — AXM shall accept publication-set-v2 descriptor sets containing up to 200 distinct valid candidates and validate their complete digest-bound admission responses; it shall reject sets containing more than 200 candidates before accepting admission evidence.
- [Publication-set digests follow versioned conformance vectors](<../../requirements/registry-publication-set-digests-follow-versioned-vectors.requirement.spec-report.md>) — Publication descriptor and set digests shall match the byte-vendorable vectors published by the Registry protocol package regardless of input object-key, candidate, or pack-dependency order; absent optional fields shall be omitted and null optional fields rejected before …
- [Resolution metadata keeps batch evidence complete and attributable](<../../requirements/registry-resolution-metadata-preserves-batch-evidence.requirement.spec-report.md>) — A Registry batch metadata exchange shall use one unique caller key per bounded request item and exactly one outcome per key regardless of response order, shall distinguish complete metadata from a page requiring continuation, and shall …
