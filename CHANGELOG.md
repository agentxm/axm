## 0.60.1 (2027-01-01)

### 🚀 Features

- Interactive updates group archive and deprecation notices and remember extensions you choose to keep until guidance or choices change, while migration preserves usable successors already installed from the same registry and shows which pack members will remain and why. ([88874b051](https://github.com/agentxm/axm/commit/88874b051))
- Refresh source evidence for native agent capabilities, correct discovery paths and mark the Firebender plugin coding agent as retired. ([864760e85](https://github.com/agentxm/axm/commit/864760e85))
- Use the project owner for trusted publishing and show the organization handle for Registry publishing identities. ([a122b7b4e](https://github.com/agentxm/axm/commit/a122b7b4e))

### ❤️ Thank You

- AgentXM CI @ci
- Craig Smitham

## 0.60.0 (2026-12-22)

### ⚠️ Breaking Changes

- Discover Skills shipped by direct npm dependencies with `axm discover`. Publishers can recommend exact directories with a package source. Preview and install a choice to retain its contents independently of future dependency changes. Use `--community <key>` to look up support for one installed dependency. ([234736570](https://github.com/agentxm/axm/commit/234736570))

  Automation using `axm discover --json` should consume the updated discovery schema. Read candidate evidence and coverage separately, allow bare Skills without a qualified reference, and use the emitted preview arguments. See `axm help package-extensions` for examples.

### ❤️ Thank You

- Craig Smitham

## 0.59.0 (2026-12-22)

### 🩹 Fixes

- Messages, help topics, schema descriptions and documentation now say "extension" where they used "package" for the extension itself; "package" remains the name of the retained on-disk unit. Registry operations are named `get extension index` and `download extension archive`, and an index read made before a download reports the diagnostic operation `registry.index` in place of `registry.package-index`. ([dbb03e35f](https://github.com/agentxm/axm/commit/dbb03e35f))

### ⚠️ Breaking Changes

- AXM now records requirements in dotspec. The experimental ([d627f489c](https://github.com/agentxm/axm/commit/d627f489c))
  `@agentxm/specification-metadata` package leaves the release cohort.

  If you use that package, keep your existing published version while migrating.
  Move goals and requirement statements into dotspec, preserving their identities
  and lineage. Keep the examples as ordinary tests and replace execution bindings
  with native `verification` links to those tests. Build and check the reports,
  run the tests, then remove the metadata imports and dependency.

### ❤️ Thank You

- Craig Smitham

## 0.58.0 (2026-12-22)

### 🚀 Features

- Flags, rule ids, and fields that name an extension now say so. `axm fork --package` is now `--source-extension`, and `axm publish --package-version` is now `--extension-version`. The lint rule `workspace/authored-package-declared` is now `workspace/authored-extension-declared`; update any `axm.json` lint configuration that names it. The hook fixture receipt and machine-output field `package` is now `extension`; run `axm hooks test` again to refresh existing receipts. `axm help publish` now says each Registry holding a renamed extension is handled on its own. ([6dd871978](https://github.com/agentxm/axm/commit/6dd871978))

### 🩹 Fixes

- Fork failures are tagged `ForkExtensionInvalid`, `ForkExtensionConflict`, and `ForkExtensionFailed` in machine-output cause chains, replacing the `ForkPackage*` tags. ([1de250bf2](https://github.com/agentxm/axm/commit/1de250bf2))

### ⚠️ Breaking Changes

- Hook authors must declare shared behavior for each binding and provide a complete native implementation for every supported target. Review native effects and failure handling before enabling a replacement. See `axm help hooks`. AXM no longer reads the Agent Plugins distribution format. Select standalone skills directly and configure MCP connections explicitly. Existing native registrations can continue running until withdrawn. Disable managed Hooks with the previous CLI before replacing old manifests. ([52b00a9a5](https://github.com/agentxm/axm/commit/52b00a9a5))

### ❤️ Thank You

- Craig Smitham

## 0.57.3 (2026-12-21)

### 🩹 Fixes

- CLI help, results, errors, and lint messages now call the thing you install, create, fork, adopt, import, publish, or uninstall an extension, or use its type noun such as knowledge bundle or pack; "package" remains for retained on-disk content and software packages. A workspace update that changes a Pack no longer asks the Registry again for metadata it already read in the same run. ([b1a319b98](https://github.com/agentxm/axm/commit/b1a319b98))

### ❤️ Thank You

- Craig Smitham

## 0.57.2 (2026-12-20)

### 🚀 Features

- Reading a package's CHANGELOG.md takes time proportional to its size, so a crafted changelog with long runs of spaces or tabs in a heading, or with many version headings, no longer stalls `axm update` or `axm publish`. ([356bacf10](https://github.com/agentxm/axm/commit/356bacf10))
- Require semver 7.8.6, which fixes a regular expression denial of service in range parsing (GHSA-rfgr-cjwv-66j6). ([4f950ea16](https://github.com/agentxm/axm/commit/4f950ea16))

### 🩹 Fixes

- `axm help publish` explains renaming a published extension more precisely: a package that was never published needs only the local rename, and a known release history decides which registries are in scope. ([f54aa2bc2](https://github.com/agentxm/axm/commit/f54aa2bc2))

### ❤️ Thank You

- Craig Smitham

## 0.57.1 (2026-12-20)

### 🚀 Features

- Registry discovery without a type filter now covers every extension type on file and HTTP registries. Newly created skills, subagents, and packs start at version 0.1.0, matching every other extension type. Recovery links for publishing follow the selected registry. ([f625dcf1c](https://github.com/agentxm/axm/commit/f625dcf1c))
- Machine output names a release-age exception with one word. In `releaseAgeBypasses` entries, `exemptionScope` is now `exceptionScope`. In `axm list --outdated`, `assessment.exemption` is now `assessment.exception`, and its scope field is `exceptionScope`. The machine-output schema definition is titled "Release Age Exception". JSON and NDJSON consumers that read the old field names need to read the new ones. ([4f5b9eccd](https://github.com/agentxm/axm/commit/4f5b9eccd))
- `axm publish` warns when a package's root CHANGELOG.md has no entry for the version being published, or when the archive selection leaves the file out, and names the step that fixes it. `axm fork` no longer copies the source's root CHANGELOG.md and says so. After an applied update, `axm update` names the versions with changelog entries and the installed CHANGELOG.md path under each updated row, and machine output carries the same facts in an optional `changelog` field on unit and pack member artifacts. Update rows for every kind now report `previousVersion`. The `@agentxm/extension-content/changelog` export parses changelog entry headings. ([9d907165d](https://github.com/agentxm/axm/commit/9d907165d))

### 🩹 Fixes

- The shell and PowerShell installers retry a failed release asset download up to three times and refuse a checksum manifest that contains any malformed entry. The PowerShell installer now accepts exactly the manifests the shell installer accepts: it refuses uppercase digests, artifact names that differ only in case, a byte-order mark, and line endings other than LF or CRLF. ([4f5b9eccd](https://github.com/agentxm/axm/commit/4f5b9eccd))

### ❤️ Thank You

- Craig Smitham

## 0.57.0 (2026-12-19)

### ⚠️ Breaking Changes

- Review install and setup changes together, see which extensions and agent outputs will change, and follow progress and recovery in the terminal. Scripts reading list JSON must use direct and pack in management and managementCounts in place of configured and implicit. Update integrations that read agentOutcomes to use agentOutputStatuses. ([967b43f1a](https://github.com/agentxm/axm/commit/967b43f1a))

### ❤️ Thank You

- Craig Smitham

## 0.56.0 (2026-12-15)

### ⚠️ Breaking Changes

- Run the same native AXM executable across installers. The npm command now requires optional dependencies and a supported macOS or glibc Linux arm64 or x64 host, or Windows x64. Keep existing pins on other hosts until a compatible build is available. Local operations avoid unnecessary saved-session access. macOS can still request approval for a new build or an older session. ([7d8daeaf5](https://github.com/agentxm/axm/commit/7d8daeaf5))

### ❤️ Thank You

- Craig Smitham

## 0.55.0 (2026-12-14)

### 🩹 Fixes

- Unify CLI result handling and derive machine-output contracts from command schemas. ([b56fd1889](https://github.com/agentxm/axm/commit/b56fd1889))

### ⚠️ Breaking Changes

- Use `axm init` to initialize a project or user workspace. Replace `axm setup` in scripts, help and schema queries with `axm init`, `axm help init` and `axm schema init`. Start machine and workspace setup at https://axm.sh/setup.md. Existing workspaces keep their configuration. ([c88e1d1e8](https://github.com/agentxm/axm/commit/c88e1d1e8))
- Breaking change for MCP authoring. `axm mcps new` now creates a disabled package without guessing an npm distribution. Set the server identity and distribution, select it in `axm.json`, then review `axm mcps enable <name> --preview` before enabling. Existing selections and activation are preserved. Sync now reconciles shared entries once, preserves TOML formatting, and reports convergence accurately. Review and inspection show host authentication intent. Request-owned `Mcp-Param-*` headers cannot be configured. ([18edd0a77](https://github.com/agentxm/axm/commit/18edd0a77))

### ❤️ Thank You

- AgentXM CI @ci
- Craig Smitham

## 0.54.1 (2026-12-13)

### 🩹 Fixes

- Simplify local trace admission and share installation checks for local packages, Hooks, and Rules. ([4455ec808](https://github.com/agentxm/axm/commit/4455ec808))

### ❤️ Thank You

- Craig Smitham

## 0.54.0 (2026-12-12)

### 🩹 Fixes

- Use the same pagination contract for Registry token listings in the CLI and the Registry protocol. ([8f5e043aa](https://github.com/agentxm/axm/commit/8f5e043aa))
- Finish local trace receipts when a slow initial write outlasts the startup wait. ([25f5b62d2](https://github.com/agentxm/axm/commit/25f5b62d2))

### ⚠️ Breaking Changes

- Breaking change for package operations. A repeated install reports a conflict if the installed package is partial or edited. Preserve the entire affected package outside the managed tree before restoring the locked copy with `axm sync`. An unchanged update covers only selected intent and resolution. For convergence, run `axm sync --preview --fail-on-change` and apply authorized repairs with `axm sync`. See `axm help workspace-state`. ([0e77a8d8a](https://github.com/agentxm/axm/commit/0e77a8d8a))

### ❤️ Thank You

- AgentXM CI @ci
- Craig Smitham

## 0.53.4 (2026-12-12)

### 🚀 Features

- Review deprecated extensions after updates or with `axm migrate`. Choose replacements, removals, or keep existing installations. Preview recommendations with `axm migrate --preview` and apply them with `axm migrate --all`. ([3ba572631](https://github.com/agentxm/axm/commit/3ba572631))

### 🩹 Fixes

- Reduce repeated filesystem reads during workspace operations and verify path identity before replacing existing files. ([781d7ddc4](https://github.com/agentxm/axm/commit/781d7ddc4))
- Check the target of a linked axm.json before treating it as a separate workspace on Windows. Preserve dangling links and recheck them when the target appears. ([f3c9b5907](https://github.com/agentxm/axm/commit/f3c9b5907))
- Show CLI outcomes and recovery first, clarify setup and installation choices, and keep full extension names visible in narrow terminals. ([0b643af0c](https://github.com/agentxm/axm/commit/0b643af0c))
- Finish a local trace receipt when its file opens after startup but before diagnostic shutdown ends. ([3b206c441](https://github.com/agentxm/axm/commit/3b206c441))
- Keep native destination paths in compact installation reports when the headline does not already name the directory. ([173efc2d7](https://github.com/agentxm/axm/commit/173efc2d7))

### ❤️ Thank You

- AgentXM CI @ci
- Craig Smitham

## 0.53.3 (2026-12-10)

### 🩹 Fixes

- `axm update` no longer plans, acquires or rewrites configured extensions that are already current. A sweep observes its Packs, skills, subagents, rules, hooks and Knowledge bundles once before it plans. An entry whose accepted resolution, canonical content and native output are all current is reported as already current without further work, and a current Pack is reported with its members as one unit. The same observation is repeated under the workspace lock, so a change made while the command runs is refused as stale instead of being missed. Git and HTTP sources that have not moved are no longer fetched and rewritten on every update, and `axm packs update` reports current Packs the same way. MCP connections, Packs with an MCP connection member or a member from a source other than a Registry, `--reinstall`, targeted updates, `install` and `sync` behave as before. Reporting changes for what is already current: `update --preview` counts current entries and Packs as already current instead of forecasting each as an update, shows a current Pack as unchanged with its members, keeps the row of a current entry that carries a warning, counts native locations as apply does, and, when everything it previews is current, names the configured agents in its header and omits the `--verbose` hint. In `--json` and `--verbose` output a current entry reports the path of its package under `agent_extensions/` and its observed agent outcomes on the artifact, and no longer reports a file count or targets. A current Pack's applied unit no longer lists a `projection:aggregate-units` member, and in `axm packs update` every current Pack reports the Pack's own outcome for each configured agent, including a Pack with a Subagent member, which reported none. When all of them are current, Packs that share a member, and a Pack and a member the workspace also declares on its own, are each reported as their own unit, so the counts equal the configured entries, and a current Pack with a hook member prints the unchanged hook settings line that standalone hooks print. ([5d11d5a56](https://github.com/agentxm/axm/commit/5d11d5a56))

### ❤️ Thank You

- Craig Smitham

## 0.53.2 (2026-12-09)

### 🚀 Features

- `@agentxm/workspace-conventions` no longer ships the staged commit gate: `bin/check-staged.mjs`, its Bash gate and lint-staged configuration, and the `lint-staged` peer dependency are removed. The package now provides only the capability-boundaries ESLint preset. Repositories that started the gate from a pre-commit hook can run their formatter followed by `axm lint --staged`, as `axm help git-hooks` describes, and keep full verification in pre-push or CI. ([b2dab3be7](https://github.com/agentxm/axm/commit/b2dab3be7))

### 🩹 Fixes

- Internal module boundaries are tightened with no change to commands, output, or failure wording: rules that were written in several places now have one owner, the CLI's screen and error modules no longer import each other in a cycle, and superseded code paths are removed. `@agentxm/extension-content` additionally exports `KNOWLEDGE_DIAGNOSTIC_SEVERITIES`, the `KnowledgeDiagnosticSeverity` type, and `extensionLintCatalogRuleMetadata`, and types `lintCatalogRuleMetadata` and `knowledgeDiagnosticRuleDefinitions` as readonly arrays rather than literal tuples. ([7d3f44dba](https://github.com/agentxm/axm/commit/7d3f44dba))
- CLI help now points to the Agent Extension Engineering pack and knowledge bundle under their full package names. ([a2bb96a1d](https://github.com/agentxm/axm/commit/a2bb96a1d))
- Restore CLI package assembly with the pinned pnpm version. Release preparation can generate a fresh candidate for the same version after main advances. ([ddb0f1567](https://github.com/agentxm/axm/commit/ddb0f1567))
- `axm update` and the other commands that inspect agent instruction files finish sooner in workspaces with many files. Instruction discovery now lists each directory once and decides from that listing which entries are files and which are directories, instead of probing every entry separately, so its cost follows the number of directories rather than the number of files. What discovery finds is unchanged. ([cea596c30](https://github.com/agentxm/axm/commit/cea596c30))

### ❤️ Thank You

- Craig Smitham

## 0.53.1 (2026-11-19)

### 🚀 Features

- Refresh extension authoring and review guidance for AXE and improve terminal operation output. ([48de47415](https://github.com/agentxm/axm/commit/48de47415))

### 🩹 Fixes

- Reuse validated inputs within each CLI invocation where owners share the same obligation: commands read, parse, hash, and resolve the same workspace documents, manifests, receipts, and native locations fewer times, while live conflict, identity, rollback, and publication checks are preserved. ([e09b2afa4](https://github.com/agentxm/axm/commit/e09b2afa4))
- Constrain the `failure.category` of an `axm verify` assessment to the `ErrorCode` vocabulary in the machine-output schema. Reported values are unchanged. ([3c4b27e82](https://github.com/agentxm/axm/commit/3c4b27e82))
- `axm verify --publish-result` verifies a release the result lists more than once only once when its entries agree, and refuses a result whose entries for one release disagree before any Registry request. ([79963c6b4](https://github.com/agentxm/axm/commit/79963c6b4))

### ❤️ Thank You

- Craig Smitham

## 0.53.0 (2026-11-15)

### 🚀 Features

- Add `axm verify` to check that exact published releases are present in a Registry, match an expected integrity from `--integrity` or a saved publish result, and have archives whose bytes match the Registry's recorded integrity. ([e1ff86151](https://github.com/agentxm/axm/commit/e1ff86151))

### 🩹 Fixes

- Reuse workspace observations consistently within bounded planning phases while preserving live mutation, review, and publication checks. ([8e22608f6](https://github.com/agentxm/axm/commit/8e22608f6))

### ⚠️ Breaking Changes

- Knowledge inspection names the rule set every diagnostic checks. Each diagnostic carries `ruleSet` (`okf-conformance`, `agentxm-profile`, or `registry-safety`), and an OKF conformance diagnostic carries `conformanceRule`, naming which of the three OKF 0.2 conformance rules it fails (`parseable-frontmatter`, `non-empty-type`, or `reserved-file-structure`). The `./knowledge` entry exports the rule sets, the conformance rules in specification order, and the classification of every code. Checks that mixed a conformance rule with softer guidance are split: a concept without a frontmatter block reports `missing-frontmatter` instead of `missing-type`; a superseded `timestamp` field or `# Citations` section reports `superseded-timestamp` or `superseded-citations` instead of `invalid-frontmatter`; an index whose section headings are all below level one reports `missing-index-heading` instead of `invalid-index`; and a `log.md` that carries frontmatter or lists its dates oldest first reports `unexpected-log-frontmatter` or `unordered-log-dates` instead of `invalid-log`, which now reports only date headings that are not ISO 8601 dates. Reserved files are held to the OKF index and log structure: a bundle-root `index.md` whose frontmatter declares anything besides `okf_version` reports `invalid-index`, and unparseable frontmatter in an `index.md` or `log.md` reports `invalid-index` or `unexpected-log-frontmatter` rather than `invalid-frontmatter`. Index, log, and title headings are read as Markdown renders them, so a `#` line inside a code block is not a heading and a setext heading is. Each `knowledge/<code>` lint rule's description names its rule set. A concept's display title now prefers its frontmatter `title`, then its first level-one heading, then its concept ID, so titles shown and searched by `axm knowledge concepts` change for concepts that declare one, and `missing-title` is reported only when both are absent. ([58694f176](https://github.com/agentxm/axm/commit/58694f176))

### ❤️ Thank You

- Craig Smitham

## 0.52.0 (2026-11-13)

### 🩹 Fixes

- Upgrade the shared Effect runtime to 4.1.1. ([999b6d54d](https://github.com/agentxm/axm/commit/999b6d54d))

### ⚠️ Breaking Changes

- Unify CLI Registry reads and exact-content admission across commands. Batch known identities, revalidate cached content before exposure, enforce invocation-wide offline behavior, and settle ambiguous publication by readback. Requires the coordinated Registry resolution contract update; older Registry contracts are unsupported. ([65d59372f](https://github.com/agentxm/axm/commit/65d59372f))

### ❤️ Thank You

- Craig Smitham

## 0.51.0 (2026-10-30)

### 🩹 Fixes

- Isolate Git source acquisition from inherited repository variables so commands run from linked-worktree hooks cannot modify the caller repository. ([707bdf355](https://github.com/agentxm/axm/commit/707bdf355))

### ⚠️ Breaking Changes

- Export accepted resolutions as CycloneDX and require deliberate acknowledgement plus current Registry eligibility before external execution exposure. ([f495a78bb](https://github.com/agentxm/axm/commit/f495a78bb))
- Adopt Effect 4.1 native CLI presentation, portable filesystem discovery, and RFC 9457 Registry responses. Regenerate Registry and Telemetry clients, use header-based request correlation, and remove superseded built-in output interception and error formats. Reject repeated single-value CLI options instead of silently choosing the first value. ([e0a575b63](https://github.com/agentxm/axm/commit/e0a575b63))

### ❤️ Thank You

- Craig Smitham

## 0.50.2 (2026-10-26)

### 🚀 Features

- Internal errors now point at the GitHub issue chooser and ask for the Diagnostic ID when one is shown, and root help's LEARN MORE gains a Report an issue row. The repository publishes GitHub issue forms for bug reports, feature requests, and agent support requests. ([7a99a66a7](https://github.com/agentxm/axm/commit/7a99a66a7))

### 🩹 Fixes

- Update Effect to 4.0.6 and the compiled CLI runtime to Bun 1.4.4, refresh build tooling and GitHub Actions, and resolve dependency security advisories. ([c56521254](https://github.com/agentxm/axm/commit/c56521254))

### ❤️ Thank You

- Craig Smitham

## 0.50.1 (2026-10-21)

### 🚀 Features

- New package `@agentxm/workspace-conventions` publishes engineering conventions for Nx and pnpm TypeScript workspaces, starting with `capabilityBoundaries` from `@agentxm/workspace-conventions/capability-boundaries`: an ESLint flat-config preset built on `eslint-plugin-boundaries` that keeps capability dependencies flowing through public domain and application entries, keeps capability code inside its domain, application, adapters and composition folders, and keeps filesystem, provider and ambient process access out of domain and application code. Workspaces extend it through ordered options (`additionalAllows`, `additionalDenials`, `policyExternalModules`, `policyRestrictedImports`, `testAccess`, `placementFiles` and `resolverConditions`) so that an added allowance never overrides a shared denial. The package is engineering support, unstable, and outside the AXM runtime. ([3f684b00e](https://github.com/agentxm/axm/commit/3f684b00e))
- `@agentxm/workspace-conventions` adds a staged commit gate for Git pre-commit hooks. A hook runs `node node_modules/@agentxm/workspace-conventions/bin/check-staged.mjs <checks-file>`; the gate isolates the index with lint-staged, runs the repository's ordered checks file against exactly what Git would commit, then typechecks the staged Nx projects and their consumers in a disposable worktree. Unstaged and untracked work stays out of every check and is restored on success or failure. `lint-staged` is a new peer dependency, and the gate also needs Git, Bash, pnpm and Nx in the workspace. ([b4eae6545](https://github.com/agentxm/axm/commit/b4eae6545))

### ❤️ Thank You

- Craig Smitham

## 0.50.0 (2026-10-21)

### 🚀 Features

- `@agentxm/extension-content/knowledge` exports `resolveKnowledgeLink`, which resolves a link authored in a Knowledge document against the bundle's file paths with the same rule Knowledge inspection uses for `authoredLinks[].resolvedConceptId`. It reports a URL as `external`, a query or fragment alone as `same-document`, a path outside the bundle as `escaped`, a bundle path with no file as `missing`, and otherwise the resolved Markdown document with its concept ID or the resolved asset, keeping the link's query and fragment. Extensionless and directory links such as `guides` and `guides/` resolve to `guides.md` or `guides/index.md`, so renderers can rewrite links without their own copy of the rule. ([df076b476](https://github.com/agentxm/axm/commit/df076b476))

### 🩹 Fixes

- Harden the shared ZIP central-directory reader. Archives must now end with exactly one end-of-central-directory record, keep their central directory directly before it, and declare entry counts that match. Multi-disk, ZIP64 and encrypted archives are rejected, as are entries whose local header disagrees with the central directory on name or compression method. Parsed entries now carry their creator version, CRC-32 and verified data offset. ([c8511892b](https://github.com/agentxm/axm/commit/c8511892b))
- `@agentxm/extension-model`, `@agentxm/extension-content`, `@agentxm/registry-protocol` and `@agentxm/specification-metadata` now declare `effect` as a peer dependency (`^4.0.5`) instead of pinning an exact runtime dependency, so a consumer supplies the one Effect runtime its process loads. The `axm.sh` CLI keeps its exact Effect pin. ([be89854b3](https://github.com/agentxm/axm/commit/be89854b3))
- External and Registry ZIP archives are now extracted through the shared central-directory reader. Extraction refuses an archive whose declared expanded size exceeds the limit before inflating any entry, and an entry whose inflated size differs from its declaration, and writes nothing until every entry has decoded. Tar and gzip-compressed tar extraction now also holds the operation's extraction slot. ([ad5c2e51a](https://github.com/agentxm/axm/commit/ad5c2e51a))
- The `axm.sh/runtime` entry now exports only the machine-output decoding surface: `MachineOutputDocumentSchema`, `detectMachineOutputDocumentKind`, `MachineEventSchema` and the configured-agent outcome schemas. It no longer exports the CLI's layer factories, runtime wrappers or global flags, and importing it no longer loads the command application. ([31733be47](https://github.com/agentxm/axm/commit/31733be47))
- The CLI names the invoked command from the route the parser resolved, so telemetry, the machine-output envelope and the interruption replay line report `axm auth whoami`, `axm auth token`, `axm skills handoff` and `axm <type> show` by their registered routes. ([bc23fb5ff](https://github.com/agentxm/axm/commit/bc23fb5ff))
- `@agentxm/extension-model/unstable/path-types` no longer exports `isWithinOrEqual` or `isStrictlyWithin`. Native agent configuration files are read through one JSON, JSONC, YAML and TOML grammar, so an empty file or a comment-only YAML document reads as an empty configuration on every path, and removing or retiring an MCP server entry honours the target agent's declared JSON or JSONC strictness. ([156896f14](https://github.com/agentxm/axm/commit/156896f14))
- `axm discover` now treats a discovery result whose resolved extension is `null` as unresolved instead of rejecting the whole Registry response. `@agentxm/registry-protocol/unstable/registry/discover-schema` keeps the discovery request schemas and no longer exports the discovery response schemas. ([a177b87bd](https://github.com/agentxm/axm/commit/a177b87bd))
- Hook, Rule and Knowledge packages are read with the same strict manifest reader everywhere, so restore, contributor reads and ref inspection reject a `hook.json` with an undeclared key, as discovery and authoring already did. ([ba85fe943](https://github.com/agentxm/axm/commit/ba85fe943))
- An IPv6 loopback Registry such as `http://[::1]:4000` is now recognized as local, so its connection failures carry the same local TLS and reachability guidance as `localhost` and `127.0.0.1`. ([af94c13c0](https://github.com/agentxm/axm/commit/af94c13c0))
- Codex subagent prompts that span several lines and contain backslashes, such as `\d` or a Windows path, or runs of three quotes, now render as valid TOML that decodes to the original prompt. ([2faa7f9f7](https://github.com/agentxm/axm/commit/2faa7f9f7))
- The lint rule contexts share one `ExtensionFileAccessor` and one generic `ManifestRuleContext`, built by `makePlatformFileAccessor` or `makeVftFileAccessor`, in place of a per-type accessor and context for each extension type. The skill and pack catalogs now build their `skill.json` and `pack.json` rules from the shared manifest envelope, so the envelope rules produce no findings for a non-native skill, including `skill/standalone-declaration-valid` and `skill/recommended-packs-valid`. `skill/frontmatter-parseable` and `skill/frontmatter-standard-valid` locate the SKILL.md frontmatter block with the same delimiter grammar as skill parsing, so a line such as `----` no longer closes it and an opening line with text after `---` is reported. The unused `SkillFrontmatterSchema` export is removed; `validateSkillFrontmatter` is the single authority for the Agent Skills frontmatter rules. ([f1376a128](https://github.com/agentxm/axm/commit/f1376a128))
- Publish, workspace configuration and authoring refusals now settle as `OperationRefused` in verbose and debug failure cause chains, and a workspace configuration refusal reports the diagnostic kind `workspace-configuration-failed` instead of `diagnostic.unclassified`. Their wording, error codes, suggestions and recovery commands are unchanged. ([d14ea11e1](https://github.com/agentxm/axm/commit/d14ea11e1))
- Verbose and debug failure cause chains name every lifecycle and workspace reconciliation refusal `OperationRefused`, and enabling or disabling an extension whose desired state is refused reports that refusal once instead of wrapping it in a second one. ([c820e8f45](https://github.com/agentxm/axm/commit/c820e8f45))
- A failure whose recovery suggestions the CLI replaces, such as a workspace failure rescoped to the user scope or a publish failure that gains the trusted-publisher recovery, now keeps its diagnostic kind, operation and `diagnosticId` in human and `--json` output. ([77d3a1085](https://github.com/agentxm/axm/commit/77d3a1085))
- Name every extension type's manifest file from the extension type table, so the manifest filename, default authored directory and type order are declared once. `axm <type> new` now refuses a name that the extension name grammar rejects, such as one ending in a hyphen, with a validation error for every type instead of an internal error. Paths inside a directory whose name starts with two dots, such as `..cache`, now count as contained. Registry and `axm view` visibility fields share the canonical extension visibility schema, and the machine-output JSON Schema references it. ([7800200cc](https://github.com/agentxm/axm/commit/7800200cc))
- Self-update subprocess failures now redact credentials with the same policy as every other CLI surface, covering AgentXM, GitHub and npm tokens, credential query parameters and JWTs. ([dcf75630f](https://github.com/agentxm/axm/commit/dcf75630f))

### ⚠️ Breaking Changes

- Browser and code sign-in now wait up to 15 minutes, and an expired code or timed-out browser sign-in is replaced once while you are still waiting. Settings links printed by the CLI now point at the web app for the Registry you signed in to. `axm login --new-account` opens account creation for browser sign-in. Plan-limit refusals now print the link to raise the limit. Removed an unused hand-off type. ([ca6a27c9c](https://github.com/agentxm/axm/commit/ca6a27c9c))
- Make setup previews faithful, select project agents explicitly, defer empty instruction files, and disable telemetry in installer version probes. ([3a68c9e87](https://github.com/agentxm/axm/commit/3a68c9e87))

### ❤️ Thank You

- Craig Smitham

## 0.49.3 (2026-10-17)

### 🩹 Fixes

- Make setup usable while signed out with evidence-based agent selection, native-output health checks, accurate telemetry disclosure, and minimal settings. Preserve human login waits outside a TTY, settle operations before JSON results, and bundle native keychain dependencies with sanitized fallback diagnostics. ([5b5667f3f](https://github.com/agentxm/axm/commit/5b5667f3f))

### ❤️ Thank You

- Craig Smitham

## 0.49.2 (2026-10-17)

### 🩹 Fixes

- Align generated Registry and telemetry clients with current API contracts, including explicit safe-integer bounds and typed telemetry health responses. ([fff7fcc59](https://github.com/agentxm/axm/commit/fff7fcc59))

### ❤️ Thank You

- Craig Smitham

## 0.49.1 (2026-10-16)

### 🩹 Fixes

- Refresh the Registry API client and batch discovery within package, declaration, and payload limits. Require complete archive responses, recheck authorization before reusing cached archives, and preserve Registry error responses. ([af3cc17ef](https://github.com/agentxm/axm/commit/af3cc17ef))

### ❤️ Thank You

- Craig Smitham

## 0.49.0 (2026-10-16)

### 🩹 Fixes

- Consolidate redundant first-party test coverage while preserving accepted requirements and shipped-artifact checks. ([2c54e5ec7](https://github.com/agentxm/axm/commit/2c54e5ec7))

### ⚠️ Breaking Changes

- Refresh runtimes, Effect and build tooling; upgrade the native keyring and report credential deletion failures. Preserve bigint filesystem identities as decimal strings in native addresses and cleanup receipts. ([285d36d80](https://github.com/agentxm/axm/commit/285d36d80))

### ❤️ Thank You

- Craig Smitham

## 0.48.0 (2026-10-16)

### ⚠️ Breaking Changes

- Regenerate the Registry and Telemetry clients against API 0.5.0 and 0.7.0 with strict end-of-input extension names. ([5c7ce5d4c](https://github.com/agentxm/axm/commit/5c7ce5d4c))

### ❤️ Thank You

- Craig Smitham

## 0.47.2 (2026-10-16)

### 🩹 Fixes

- Preserve tool-owned TOML values across lockfile updates, reject ambiguous declarations and malformed immutable identifiers, and emit readable deterministic binding and projection tables. ([7ca9d9ac1](https://github.com/agentxm/axm/commit/7ca9d9ac1))
- Recover sign-in after expired or revoked credentials and retain HTTP evidence when Registry response decoding fails. ([79def0d9a](https://github.com/agentxm/axm/commit/79def0d9a))

### ❤️ Thank You

- Craig Smitham

## 0.47.1 (2026-10-15)

### 🩹 Fixes

- Recognize Antigravity remote MCP autodetection so workspace reconciliation accepts its generated serverUrl entries. ([788daa167](https://github.com/agentxm/axm/commit/788daa167))

### ❤️ Thank You

- Craig Smitham

## 0.47.0 (2026-10-15)

### ⚠️ Breaking Changes

- Bind every Registry operation to one validated endpoint. A Registry `location` and `--registry` URL must be an http(s) origin or a `file:` URL without credentials, a query, a fragment, or (for http(s)) a path; equivalent spellings name one Registry and share its saved session. A default or named source that no settings configure, or settings that cannot be read, now fails with a typed `registry-source-unknown` problem or the settings diagnostic instead of falling back to the AgentXM Registry, and commands that never use a Registry no longer read the selection. `AXM_TOKEN`, `AXM_TOKEN_FILE`, and a GitHub Actions identity are presented only to the settings-selected default Registry: a pipeline that publishes to another Registry with `--registry` must make it the `defaultRegistry` or use a saved session. AXM refuses Registry and GitHub ID-token redirects, keeps credentials within their Registry origin, and refuses authentication, deprecation, yank, and archive against a file Registry with a `registry-operation-unsupported` problem before any request or change. Equal names from different Registries stay distinct, Pack show reports each member's declaration, source identity, and resolution status, and an absent Registry constraint admits exactly what `*` admits: a workspace holding an unconstrained prerelease is refused by sync until `axm update` selects an admitted version. ([db207c7dd](https://github.com/agentxm/axm/commit/db207c7dd))
- Store the workspace lockfile as TOML in `axm.lock` (lockfile version 1) instead of YAML in `axm-lock.yaml` (version 12), in project and user scope. Each retained package is one `[[package]]` record whose `id` is its directory under `agent_extensions/`, each selected extension is one binding line with its declared `name`, MCP selections are `[[mcp]]` rows, projection currency moves to `[projections.<kind>]` tables, and other tools may keep data under `[tool.<name>]`, which AXM preserves and never reads. AXM rewrites the whole file canonically, so the same state produces the same bytes on every machine, and comments or hand edits do not survive the next write. Nothing is migrated: a workspace that still has `axm-lock.yaml` is refused as an older lockfile, even beside an `axm.lock`, until you back the file up outside the workspace, remove it, review `axm sync --preview`, and run `axm sync`. External resolutions may advance, and because the old projection records are not read, replacing a differing whole file needs `--replace-unrecorded` once. Lockfile syntax errors now name TOML. ([83c98c47b](https://github.com/agentxm/axm/commit/83c98c47b))

### ❤️ Thank You

- Craig Smitham

## 0.46.0 (2026-10-14)

### ⚠️ Breaking Changes

- Fence managed regions by name alone, as `<!-- axm:<name> -->` and `<!-- /axm:<name> -->`, and record projection generation currency and last-written digests in a `projections` section of the lockfile, now version 12. AXM refuses version 11 lockfiles: recreate the lockfile as the workspace-state help topic describes, then run `axm sync --replace-unrecorded` once so AXM records the projections it already wrote. Subagent files carry no banner, and instruction copies, `.gitignore` regions and Subagent files are guarded by recorded rows: `--replace-unrecorded` overwrites a planned file AXM has no record of writing, and `--discard-modified` deletes a projected file edited since AXM wrote it. `axm instructions adopt` no longer takes `--file`. Blocks written in the old `axm:start`/`axm:end`/`axm:point` and `axm:file` grammar are left in place as plain text; delete them by hand after syncing. ([c3334f99c](https://github.com/agentxm/axm/commit/c3334f99c))

### ❤️ Thank You

- Craig Smitham

## 0.45.0 (2026-10-12)

### 🩹 Fixes

- Reject unknown commands even with help or version flags, and explain the fully qualified target required by sync. ([1fd577800](https://github.com/agentxm/axm/commit/1fd577800))
- Preserve lint finding classifications and output failure diagnostics; treat closed output consumers as cancellation. ([7cb2914f9](https://github.com/agentxm/axm/commit/7cb2914f9))

### ⚠️ Breaking Changes

- Ask one install question across every extension type a source offers, name native destinations once beneath the ledger, and offer only what a workspace source authors. Run setup on a first install a person can answer, leave the instruction-file choice unrecorded on an unattended one, and let `axm setup` settle that choice in an existing workspace. ([2da0455d9](https://github.com/agentxm/axm/commit/2da0455d9))

### ❤️ Thank You

- Craig Smitham

## 0.44.0 (2026-10-10)

### 🩹 Fixes

- Say signing in from your terminal in `axm login`, matching the browser's approval page. The terminal asks you to open one link and check the code it shows, counts down as m:ss, and names the signed-in account by its email (the machine login result adds `email`). Canceled, expired and stopped sign-ins say what happened in plain words, and a plain `axm login` now picks up a sign-in that is still pending. ([75389c285](https://github.com/agentxm/axm/commit/75389c285))
- Upgrade to Effect 4.0.2 and `@effect/openapi-generator` 4.0.2. The generated Registry client is unchanged. ([9c0d16d0c](https://github.com/agentxm/axm/commit/9c0d16d0c))

### ⚠️ Breaking Changes

- Preserve producer failure identity and request evidence through CLI settlement. Share a diagnostic ID across console, JSON, restricted local records and consent-controlled telemetry. Add local diagnostic review and hash-bound export, bounded publish failure groups and AXM TypeScript source attribution. Adopt Telemetry Ingest API 0.5.0. ([abdc20d59](https://github.com/agentxm/axm/commit/abdc20d59))
- Adopt Registry API 0.2.0. Owner and type listings follow Registry cursor pages to the end. Registry problem codes reported in `metadata.response.problemCode` are now snake_case (for example `publish_quota_exceeded`, `publish_precondition_changed`), and token, identity, extension and publish responses are read with camelCase fields. Requires the Registry API 0.2.0 contract. The CLI now targets Telemetry Ingest API 0.6.0. ([104f306ed](https://github.com/agentxm/axm/commit/104f306ed))
- Rationalize the pre-launch CLI contract: unify command vocabulary, registry selection, help metadata, inventory and machine-output schemas; add root activation; retire ambiguous and redundant inputs without compatibility aliases. ([f8f7b24d1](https://github.com/agentxm/axm/commit/f8f7b24d1))

### ❤️ Thank You

- Craig Smitham

## 0.43.0 (2026-10-07)

### 🩹 Fixes

- Configure detected agents on first install and accurately preview, apply, and report setup targets. ([eb64ac72a](https://github.com/agentxm/axm/commit/eb64ac72a))

### ⚠️ Breaking Changes

- Replace publish.ignore with inherited Git ignore selection and explicit include/exclude policies. Reuse the resolved distribution for archive previews, source review, freshness validation, and Registry source-switch comparison; add original-path file selection for existing-directory publication. ([e51f61459](https://github.com/agentxm/axm/commit/e51f61459))

### ❤️ Thank You

- Craig Smitham

## 0.42.1 (2026-10-07)

### 🚀 Features

- Support bounded publication sets containing up to 200 candidates. ([b05c25aee](https://github.com/agentxm/axm/commit/b05c25aee))

### 🩹 Fixes

- Preserve skill content and native identity across adoption, installation, and publication. ([a3da767f8](https://github.com/agentxm/axm/commit/a3da767f8))

### ❤️ Thank You

- Craig Smitham

## 0.42.0 (2026-10-07)

### 🚀 Features

- Adopt stable Library IDs in the Registry client, remove obsolete named-Library ([500a368ad](https://github.com/agentxm/axm/commit/500a368ad))
  target parsing, and adopt the published AgentXM Knowledge 1.4.0 bundle.

### ⚠️ Breaking Changes

- Enable opt-out telemetry with stable public skill identities and caller-agent attribution. ([41c4c918e](https://github.com/agentxm/axm/commit/41c4c918e))

### ❤️ Thank You

- Craig Smitham

## 0.41.0 (2026-10-06)

### 🩹 Fixes

- Update Git and TOML dependencies for security fixes while preserving noninteractive Git transport settings and rejecting unsafe configuration includes. ([9724af25a](https://github.com/agentxm/axm/commit/9724af25a))

### ⚠️ Breaking Changes

- Serve release content, native installers, and CLI updates from the production distribution origin. Publish verified immutable release artifacts directly to R2 before updating the latest version pointer. ([9b17a975c](https://github.com/agentxm/axm/commit/9b17a975c))

### ❤️ Thank You

- Craig Smitham

## 0.40.0 (2026-10-05)

### ⚠️ Breaking Changes

- Upgrade to Effect 4.0.1 and refresh Node, pnpm, Bun, compiler diagnostics, and test tooling. Preserve generated schema validation and fix Knowledge updates with shared native instruction readers. ([ac2440476](https://github.com/agentxm/axm/commit/ac2440476))

### ❤️ Thank You

- Craig Smitham

## 0.39.0 (2026-10-04)

### 🩹 Fixes

- Share finite native location observations during read-only workspace discovery, preserving fresh filesystem resolution for later scans and mutation admission. ([93a7ae2f7](https://github.com/agentxm/axm/commit/93a7ae2f7))
- Resolve the operating-system account home through an isolated copy of the bundled runtime, avoiding PowerShell startup while preserving the shared coordination namespace under workspace home overrides. ([87a5c1ed8](https://github.com/agentxm/axm/commit/87a5c1ed8))

### ⚠️ Breaking Changes

- Replace the universal Hook manifest with explicit native implementations, typed consumer configuration, scoped native activation, bounded fixture testing, and conservative native import/export. Hook creation starts inactive; executable hooks no longer fall back to instructions. Existing Hook manifests must be reauthored for the new contract. ([ef3377fb6](https://github.com/agentxm/axm/commit/ef3377fb6))
- `axm publish` now skips any selected version the registry already has, yanked versions included, before linting, building, or validating it, and reports it as already published; the `--on-existing` flag is removed from every publish command. ([e6f4479d5](https://github.com/agentxm/axm/commit/e6f4479d5))

### ❤️ Thank You

- Craig Smitham

## 0.38.0 (2026-10-01)

### 🩹 Fixes

- Protect native locations across aliases and workspace authorities, verify physical postconditions, and report ownership units, consumers, readiness, and retention accurately. ([5afeaabaa](https://github.com/agentxm/axm/commit/5afeaabaa))
- Reuse independently cached platform binaries and stage host executables from their verified producer. ([a92a2fdd7](https://github.com/agentxm/axm/commit/a92a2fdd7))

### ⚠️ Breaking Changes

- Refresh agent capability evidence and product identity; add FX, Muse Code, MiMo Code and Coder Agents; publish a versioned qualified catalog contract. ([12e00d9f2](https://github.com/agentxm/axm/commit/12e00d9f2))

### ❤️ Thank You

- Craig Smitham

## 0.37.3 (2026-09-30)

### 🩹 Fixes

- Fix physical Windows case aliases and verify native binary lifecycle before release ([6a2750c47](https://github.com/agentxm/axm/commit/6a2750c47))

### ❤️ Thank You

- Craig Smitham

## 0.37.2 (2026-09-30)

### 🚀 Features

- Allow release E2E checks to complete under full CI load ([f81ebb15c](https://github.com/agentxm/axm/commit/f81ebb15c))
- Recognize Command Code and Qoder MCP environment references ([93a1e57fd](https://github.com/agentxm/axm/commit/93a1e57fd))
- Keep native region source proof portable and add explicit instruction region adoption ([04badcbf1](https://github.com/agentxm/axm/commit/04badcbf1))
- Support nested native MCP containers and OpenCode V2 symbolic environment references ([967f8b32e](https://github.com/agentxm/axm/commit/967f8b32e))

### ❤️ Thank You

- Craig Smitham

## 0.37.1 (2026-09-29)

### 🚀 Features

- Fix Yarn Classic global installs by bundling the tested Effect Node runtime ([982c1c16b](https://github.com/agentxm/axm/commit/982c1c16b))

### ❤️ Thank You

- Craig Smitham

## 0.37.0 (2026-09-29)

### 🚀 Features

- Report CLI failures as a bounded, privacy-preserving telemetry report with an inspectable preview mode. An opted-in invocation sends at most one error report, carrying only an allowlisted failure kind, category, class, and handled flag, the time it occurred, the phase, command name, client facts, and random correlation IDs, never messages, stack traces, arguments, paths, or environment values. `AXM_TELEMETRY_PREVIEW=1` prints each would-be telemetry payload to stderr and sends nothing. ([2589d171f](https://github.com/agentxm/axm/commit/2589d171f))
- Publish from GitHub Actions without a stored secret. In a job granted `permissions: id-token: write`, AXM exchanges the job's GitHub Actions ID token, requested for the default Registry's origin, for a short-lived workload token scoped to the matching trusted publisher, once per invocation, only when a command needs a credential, and after `AXM_TOKEN` and `AXM_TOKEN_FILE`; reads that need no credential stay anonymous, and `AXM_TRUSTED_PUBLISHING=0` turns the exchange off. `axm whoami` names the trusted publisher, `axm token --output token` writes the workload token, and a job the Registry cannot accept fails with `auth_required` naming the missing permission or trusted publisher. A refused scope or resource limit on a workload token now points at the trusted publisher's permissions, and error reports redact AgentXM session, refresh, personal access, and workload tokens wherever they appear. ([ad53d9273](https://github.com/agentxm/axm/commit/ad53d9273))

### 🩹 Fixes

- Git-backed commands and `axm publish` source-state checks no longer fail when the shell exports `EDITOR`, `VISUAL`, `GIT_EDITOR`, or `GIT_SEQUENCE_EDITOR`. When publish cannot assess an extension's source state, it now reports Git's reason, with URL passwords redacted. ([32c90f4ff](https://github.com/agentxm/axm/commit/32c90f4ff))
- `axm lint` judges official AXM skill compatibility only from the package the workspace's settings and lock state select, so a stale extra copy on disk no longer fails or rescues it, and findings name that package's path. `axm skills install @agentxm/skills/axm --bundled` now verifies the installed skill bytes and restores the workspace if they are not the bundled, compatible release. ([a0407bcd4](https://github.com/agentxm/axm/commit/a0407bcd4))

### ⚠️ Breaking Changes

- Model native agent read locations independently of AXM writers and report physical ownership, writer capabilities, conflicts, and recovery in plan-result-v4. Guard shared native mutations against every known reader and captured filesystem boundary, preserve concurrent changes during rollback, and restore eligible new-intent insertions exactly when withdrawn. Capture native roots once per invocation and keep staged lint observations within their indexed view. ([ac57f5f46](https://github.com/agentxm/axm/commit/ac57f5f46))

### ❤️ Thank You

- Craig Smitham

## 0.36.0 (2026-09-27)

### 🚀 Features

- Device-code sign-in no longer prints security warnings or copies to the clipboard on its own; pressing `c` copies the pre-filled link, over SSH through the terminal (OSC 52). `axm login` also chooses device code on Linux outside WSL when no display or `BROWSER` is set. ([#453](https://github.com/agentxm/axm/pull/453))

### ⚠️ Breaking Changes

- Split the workspace package into `@agentxm/workspace-kernel`, `@agentxm/extension-kinds`, and `@agentxm/workspace-features`, each exposing one entry point per slice. Consumers of the unstable programmatic APIs must adopt the new package coordinates and slice entry points. ([6e13590fb](https://github.com/agentxm/axm/commit/6e13590fb))

### ❤️ Thank You

- Craig Smitham

## 0.35.0 (2026-09-25)

### 🩹 Fixes

- Preserve credentials and upgrade recovery state on storage failures; make command output completion, cancellation, and publish-lock ownership reliable. ([#429](https://github.com/agentxm/axm/pull/429))
- Preserve configuration source failures when selecting cache and workspace paths, without fallback writes or registry requests. ([#430](https://github.com/agentxm/axm/pull/430))
- Honor injected environment configuration and preserve source failures across discovery, agent operations, and CLI interaction. ([#431](https://github.com/agentxm/axm/pull/431))
- Scope workspace file-write coordination to each invocation and release inactive path locks. ([#432](https://github.com/agentxm/axm/pull/432))

### ⚠️ Breaking Changes

- Require structured deprecation reasons and add explicit workspace migration with preview, diagnostics, and complete warnings. ([#450](https://github.com/agentxm/axm/pull/450))

### ❤️ Thank You

- Craig Smitham

## 0.34.0 (2026-09-22)

### 🩹 Fixes

- Batch configured Pack metadata after workspace preparation, and preserve executable and access permissions when copying extension content. ([#418](https://github.com/agentxm/axm/pull/418))

### ⚠️ Breaking Changes

- Preserve CLI history with an accumulating transcript, scoped interactive controls, and standalone command results. ([#419](https://github.com/agentxm/axm/pull/419))

### ❤️ Thank You

- Craig Smitham

## 0.33.1 (2026-09-22)

### 🚀 Features

- Batch Registry resolution and validate cached exact archives ([#416](https://github.com/agentxm/axm/pull/416))

### ❤️ Thank You

- Craig Smitham

## 0.33.0 (2026-09-22)

### 🩹 Fixes

- Improve lifecycle acquisition, Pack resolution, accepted state batching, and Registry metadata protocol ([#410](https://github.com/agentxm/axm/pull/410))

### ⚠️ Breaking Changes

- Raise the supported Node runtime floor to 24. `axm.sh` now declares ([#397](https://github.com/agentxm/axm/pull/397))
  `engines: { "node": ">=24.19.0" }`, so installing through npm on Node 22
  reports `EBADENGINE`. The install-script and Homebrew distributions ship a
  self-contained binary and are unaffected.

### ❤️ Thank You

- Claude Opus 5 (1M context)
- Craig Smitham

## 0.32.3 (2026-09-21)

### 🩹 Fixes

- Retry failed POSIX installer release downloads ([#391](https://github.com/agentxm/axm/pull/391))

### ❤️ Thank You

- Craig Smitham

## 0.32.2 (2026-09-20)

### 🩹 Fixes

- Make the packaged CLI installable with Yarn Classic without publishing private implementation packages. ([#388](https://github.com/agentxm/axm/pull/388))

### ❤️ Thank You

- Craig Smitham

## 0.32.1 (2026-09-20)

### 🩹 Fixes

- Fix Yarn Classic installation of the bundled CLI package. ([#386](https://github.com/agentxm/axm/pull/386))

### ❤️ Thank You

- Craig Smitham

## 0.32.0 (2026-09-20)

### ⚠️ Breaking Changes

- Add first-class Registry, Git, and path sources with portable package recommendations and atomic source switching. ([#382](https://github.com/agentxm/axm/pull/382))
- Place source acquisition, discovery, publishing, and native agent adapters with ([#369](https://github.com/agentxm/axm/pull/369))
  the workspace capabilities that own their policy. Partition Registry access
  into explicit authentication, credential, and environment-adapter entry points.

- Consolidate workspace state, resolution, projection, materialization, reconciliation, and transaction capabilities under the workspace package. Consumers of the unstable programmatic APIs must adopt the new owner-specific workspace entry points. ([#365](https://github.com/agentxm/axm/pull/365))

### ❤️ Thank You

- Craig Smitham

## 0.31.1 (2026-09-15)

### 🩹 Fixes

- Fix npm CLI dependency installation and Registry skill archive ingestion. ([#367](https://github.com/agentxm/axm/pull/367))

### ❤️ Thank You

- Craig Smitham

## 0.31.0 (2026-09-15)

### 🩹 Fixes

- Preserve local Registry existence and directory-read failures with their original causes instead of treating inaccessible storage as absent. Prevent publishing from replacing an existing index when its existence cannot be determined. ([#338](https://github.com/agentxm/axm/pull/338))
- Read valid deflate archive entries across Node and workerd while preserving exact decompression limits and typed size failures. ([#341](https://github.com/agentxm/axm/pull/341))

### ⚠️ Breaking Changes

- Own pack dependency admission and prospective version resolution in the extension model, keep Registry guidance in the protocol adapter, and evaluate each pack constraint independently. Consumers of the unstable programmatic policy API must adopt the new domain contract. ([#333](https://github.com/agentxm/axm/pull/333))

### ❤️ Thank You

- Craig Smitham

## 0.30.2 (2026-09-13)

### 🚀 Features

- Own package and script self-update execution, verification, and recovery through capability ports. ([#304](https://github.com/agentxm/axm/pull/304))
- Add a read-only AXM skill doctor mode with an actionable cleanup report, diagnose user and project scopes together in lint, classify leftover and undeclared workspace content, and resolve replacements named in deprecation notes. ([#305](https://github.com/agentxm/axm/pull/305))
- Separate read-only upgrade assessment from installer execution ([#311](https://github.com/agentxm/axm/pull/311))

### 🩹 Fixes

- Fix shared MCP credential references, preflight conflicts, and failed-install rollback. ([#300](https://github.com/agentxm/axm/pull/300))
- Preserve Effect service and failure contracts in CLI test fixtures. ([#328](https://github.com/agentxm/axm/pull/328))
- Declare authorization exchange server failures and preserve bounded polling retries through the generated Registry client ([#326](https://github.com/agentxm/axm/pull/326))

### ❤️ Thank You

- Claude Opus 5 (1M context)
- Craig Smitham

## 0.30.1 (2026-09-12)

### 🚀 Features

- Repair automatic release publication CI identity resolution. ([#298](https://github.com/agentxm/axm/pull/298))

### 🩹 Fixes

- Own startup update checks in CLI maintenance, scope optional refresh work to the command, and preserve distinct current results in verification reports. ([#296](https://github.com/agentxm/axm/pull/296))

### ❤️ Thank You

- Craig Smitham

## 0.30.0 (2026-09-12)

### ⚠️ Breaking Changes

- Reconcile extension lifecycle from desired state, preserve accepted content during activation and sync, and report exact uninstall effects. Introduce the shared workspace-reconciliation capability and explicit declaration and closure ownership contracts. ([f6168c2f9](https://github.com/agentxm/axm/commit/f6168c2f9))

### ❤️ Thank You

- Craig Smitham

## 0.29.4 (2026-09-12)

### 🩹 Fixes

- Publish the generated specification catalog evidence omitted from the prior release candidate. ([#270](https://github.com/agentxm/axm/pull/270))

### ❤️ Thank You

- Craig Smitham

## 0.29.3 (2026-09-12)

### 🚀 Features

- Synchronize the Registry client contract with the current server schema. ([#268](https://github.com/agentxm/axm/pull/268))

### ❤️ Thank You

- Craig Smitham

## 0.29.2 (2026-09-11)

### 🚀 Features

- Fix clean installs by aligning the Effect runtime cohort. ([a6930cb93](https://github.com/agentxm/axm/commit/a6930cb93))

### ❤️ Thank You

- Craig Smitham

## 0.29.1 (2026-09-11)

### 🚀 Features

- Pin the Effect Node runtime prerelease cohort to restore clean package installations. ([#263](https://github.com/agentxm/axm/pull/263))

### ❤️ Thank You

- Craig Smitham

## 0.29.0 (2026-09-11)

### ⚠️ Breaking Changes

- Add opt-in, privacy-preserving product activity telemetry for the AXM CLI and ([e307fab5b](https://github.com/agentxm/axm/commit/e307fab5b))
  keep local preview versions below their stable release candidate.

### ❤️ Thank You

- Craig Smitham

## 0.28.13 (2026-09-11)

### 🩹 Fixes

- Memoize per-session credential reads with Effect Cache, and stop an interrupted credential read from wedging later reads of the same registry. ([9c3130b19](https://github.com/agentxm/axm/commit/9c3130b19))

### ❤️ Thank You

- Claude Opus 5 (1M context)
- Test @osintorg

## 0.28.12 (2026-09-08)

### 🩹 Fixes

- Make browser sign-in completion truthful and human verification handoffs resumable.

### ❤️ Thank You

- Test

## 0.28.11 (2026-09-08)

### 🩹 Fixes

- Fix hosted development browser sign-in to use the matching authorization web origin and callback issuer.
- Clarify device authorization scope documentation against the registered client allowlist.
- Take test worker count from a shared execution profile so hosted runners stay bounded while developer machines use the available cores, and enable the Vitest filesystem module cache.

### ❤️ Thank You

- Claude Opus 5 (1M context)
- Craig Smitham
- Test

## 0.28.10 (2026-09-07)

### 🩹 Fixes

- Build stable-promotion helper dependencies from the workspace graph before starting publication.
- Refresh Registry error response contracts and generated client.

### ❤️ Thank You

- Craig Smitham
- Test

## 0.28.9 (2026-09-05)

### 🩹 Fixes

- Fix Windows published-package verification by resolving batch launchers before entering the isolated installation directory.
- Keep Registry release previews aligned with the CLI command contract and validate their options against the real parser.

### ❤️ Thank You

- Craig Smitham
- Test

## 0.28.8 (2026-09-05)

### 🚀 Features

- Consolidate Registry identity on /auth/me and report safe effective authority in whoami, including credential type, scopes, extension restrictions, and truthful expiry.

### 🩹 Fixes

- Explain the login timeout prerequisite and show a bounded device sign-in wait.
- Keep clean workspace installs free of unbuilt CLI bin links while preserving the published executable.

### ❤️ Thank You

- Craig Smitham
- Test

## 0.28.7 (2026-09-04)

### 🩹 Fixes

- Accept compatible prerelease AXM skill cohorts during workspace lint.

### ❤️ Thank You

- Test

## 0.28.6 (2026-09-04)

### 🚀 Features

- # Uninstall retires a pack whose package cannot be read
  - `axm packs uninstall` and `axm uninstall <fqn>` now retire a desired pack
    whose own package manifest is missing or cannot be decoded. The pack's
    `axm.json` entry and its `axm-lock.yaml` resolution are removed; no content
    is deleted, because none of it could be verified. Restoring a manifest purely
    to satisfy the graph gate is no longer necessary.
  - The result reports such a removal as registration-only. The plan unit carries
    a warning naming the pack, the reason, the unreadable manifest path, what was
    left in place, and the remedy, and the pack's canonical path is reported
    unchanged rather than removed.
  - Uninstall still fails closed, and changes nothing, when a pack other than the
    target is incomplete, or when the target's manifest is readable and
    disagrees with the workspace. The
    `packs/uninstall/desired-state-graph-complete` blocker keeps its identity;
    its detail now names the remedy for each blocking pack that was not selected.

- Publish one schema-backed lifecycle event stream for every long-running
  operation (operation, phase, unit, progress, waiting, and settled events) that
  the live frame, the machine progress writer, and telemetry consume
  independently; project it into a live task tree with numeric progress and
  first-class waiting and rollback, collapsing into the transcript before the
  settled document prints. Lay tables and change rows out responsively (width
  hints, priorities, wrapping, dropped columns, and a stacked fallback under
  forty columns) with headers aligned to their cells, paint non-terminal streams
  plain and unbounded with per-stream color, add an ASCII glyph fallback, and
  ship the design gallery, renderer conformance suite, and terminal design,
  interaction, and live-event decision documentation. The machine progress
  event on stderr now carries the encoded lifecycle event in place of the
  label-derived `phase`, `percent`, and `message` fields.

- Resolve `axm upgrade` through the promoted stable-release channel by default,
  support exact stable versions without discovery, gate package-manager mutation
  on target availability, preserve validated channel metadata for update checks,
  and publish the shared stable-channel document contract and promotion tooling.

- # Agent targeting is workspace membership

  ## Breaking changes
  - `--agent` is removed from `skills new`, `subagents new`, `skills update`,
    `subagents update`, `mcps add`, and `mcps install`. Agent selection exists
    only to choose the workspace's configured agents (`setup`, `agents add`,
    `agents remove`) or to filter a listing (`skills list`, `subagents list`).
  - `--agent` on `setup`, `skills list`, and `subagents list` is validated against
    the supported agent catalog; an unsupported identifier is rejected when the
    command line is parsed.
  - MCP server entries in `axm.json` no longer accept an `agents` inclusion list.
    A settings document carrying the key fails validation and gates every
    operation; there is no migration or dual read. Every configured MCP server
    reaches every configured agent that can represent it, and an agent that
    cannot is reported as `unsupported`.
  - The lint rule `workspace/mcps-shared-target-compatible` is retired from the
    published rule catalog and settings schema.
  - The `uninstallSkill` lifecycle operation is removed from
    `@agentxm/workspace/lifecycle`; `SkillManager` owns skill removal.
  - `mcps import` records an adopted server once, without an agent subset; the
    next reconciliation projects it to every configured, capable agent.

### 🩹 Fixes

- Leave a Knowledge bundle whose package is missing or invalid out of the generated instructions file and report the omission, its reason, and its remedy, instead of failing unrelated install, enable, disable, uninstall, and pack operations.
- Remove the lifecycle `status` field from the shared executable-specification contract: a specification on `main` is accepted authority, the metadata decoder rejects unknown fields, and the per-change verdict is the specification impact of a change.

### ❤️ Thank You

- Claude Fable 5.1
- Claude Opus 5 (1M context)
- Craig Smitham
- Test

## 0.28.5 (2026-09-03)

### 🚀 Features

- # Shared executable-specification contract

  ## New public surface
  - `@agentxm/extension-model/unstable/specifications` publishes the shared
    executable-specification contract: the six-lens `class` vocabulary
    (`functional`, `quality`, `constraint`, `external-conformance`,
    `human-factors`, `process`), the role, boundary, selection, method, and
    quality-characteristic vocabularies, the `SpecificationMetadata` shape with
    `statement`, `status`, `boundaryRationale`, `derivedFrom`, `supersedes`,
    `assumptions`, `openQuestions`, and `limitations`, the shared product-goal
    registry (`sharedProductGoals`), Schema-backed decoders, and the pure
    `checkSpecificationCorpus` conformance check that every AgentXM
    specification corpus runs.

  ## Breaking changes
  - The AXM specification corpus is rebound to the shared contract. The former
    `installability`, `compatibility`, `performance`, and `security` classes are
    now `quality` with a `characteristic`; `usability` is `human-factors`; and
    `architecture` is `constraint`. `pnpm test:spec --class` selects by the new
    lens and `--characteristic` selects a quality characteristic;
    `pnpm test:compatibility` and `pnpm test:performance` select by
    characteristic.
  - `specifications/support/contract.ts` is removed; specifications import
    `defineSpecification` and its companions from
    `@agentxm/extension-model/unstable/specifications`. The local product-goal
    registry keeps only AXM-specific goals and references shared goals by
    identity.

- Add locally named MCP connections and typed CLI screen output, and improve workspace lint, projection recovery, publishing, and release reliability.

### ❤️ Thank You

- Claude Fable 5.1
- Craig Smitham
- Test

## 0.28.4 (2026-09-02)

### 🚀 Features

- Complete the package-architecture migration by replacing the monolithic extension-management package with focused feature and workspace packages, typed failures, and enforced dependency boundaries.

### ❤️ Thank You

- Craig Smitham

## 0.28.3 (2026-08-30)

### 🚀 Features

- Decompose the public package architecture: replace `@agentxm/client-core` with the shared extension model (`@agentxm/extension-model`), the Registry wire contracts (`@agentxm/registry-protocol`), and the extension-management domain (`@agentxm/extension-management`); move generated site content to `axm.sh`; absorb `@agentxm/client-utils`. All published surfaces remain unstable `./unstable/*` subpaths.

### ❤️ Thank You

- Claude Opus 5 (1M context)
- Craig Smitham

## 0.28.2 (2026-08-29)

### 🩹 Fixes

- Remove low-value CLI action service layers and redundant wrappers.
- Uninstall source-free inline MCP servers from user workspaces and agent projections.
- Report empty preview plans as no-ops, including successful sync convergence assertions.

### ❤️ Thank You

- Craig Smitham

## 0.28.1 (2026-08-26)

### 🩹 Fixes

- Fix source-qualified AXM skill verification paths. ([e06ab3b24](https://github.com/agentxm/axm/commit/e06ab3b24))

### ❤️ Thank You

- Craig Smitham

## 0.28.0 (2026-08-25)

### ⚠️ Breaking Changes

- Qualify acquired extension storage by source and preserve source identity. ([0ee512d45](https://github.com/agentxm/axm/commit/0ee512d45))

### ❤️ Thank You

- Craig Smitham

## 0.27.18 (2026-08-25)

### 🚀 Features

- Adopt authored and acquired workspace layout (AXM-1588), align operation lifecycle guidance, and upgrade Effect to 4.0.0-rc.112. ([07bd016f8](https://github.com/agentxm/axm/commit/07bd016f8))

### ❤️ Thank You

- Craig Smitham

## 0.27.17 (2026-08-23)

### 🚀 Features

- Let Knowledge authors and workspaces control instruction entries.
- Make Registry archive policy inspectable and validate filtered packages.

### 🩹 Fixes

- Route generated Knowledge bundle instructions to concept discovery.

### ❤️ Thank You

- Craig Smitham

## 0.27.16 (2026-08-23)

### 🩹 Fixes

- Make the official AXM skill a broad, bounded extension-management front door and restrict publishing to workspace-authored packages with precise archive-integrity guidance.

### ❤️ Thank You

- Craig Smitham

## 0.27.15 (2026-08-20)

### 🚀 Features

- Make device-code login retry-safe, expose complete verification links, and request least-privilege Registry scopes.

### ❤️ Thank You

- Craig Smitham

## 0.27.14 (2026-08-20)

### 🚀 Features

- Stabilize instruction projection ownership and cleanup, preserve Registry HTTP failure details, and align agent and extension reconciliation.

### ❤️ Thank You

- Craig Smitham

## 0.27.13 (2026-08-19)

### 🩹 Fixes

- Recognize managed skill projections that resolve through chained symlinks.

### ❤️ Thank You

- Craig Smitham

## 0.27.12 (2026-08-19)

### 🚀 Features

- Unify managed-file ownership under one versioned grammar with fail-closed cleanup, lint diagnostics, and formatter-stable reconciliation.

### ❤️ Thank You

- Craig Smitham

## 0.27.11 (2026-08-19)

### 🩹 Fixes

- Preserve the JSON/NDJSON output contract when runtime warnings occur and align release verification with explicit setup scope.

### ❤️ Thank You

- Craig Smitham

## 0.27.10 (2026-08-19)

### 🚀 Features

- Stabilize workspace reconciliation, command and output contracts, setup targeting, platform projections, and recovery behavior for the MVP launch.

### ❤️ Thank You

- Craig Smitham

## 0.27.9 (2026-08-17)

### 🩹 Fixes

- Fix CLI help-path resolution, clarify minimum-release-age output, and reuse installed package content during no-op updates. ([ce6065cf](https://github.com/agentxm/axm/commit/ce6065cf))

### ❤️ Thank You

- Craig Smitham

## 0.27.8 (2026-08-17)

### 🩹 Fixes

- Upgrade Effect to 4.0.0-rc.110 ([cdc296a0](https://github.com/agentxm/axm/commit/cdc296a0))

### ❤️ Thank You

- Craig Smitham

## 0.27.7 (2026-08-16)

### 🩹 Fixes

- Isolate CLI invocation directories from process-wide state and make upgrade detection independent of global flag order.

### ❤️ Thank You

- Craig Smitham

## 0.27.6 (2026-08-16)

### 🚀 Features

- Add structured extension deprecation guidance, conditional publisher transitions, and complete lifecycle inspection across AXM commands.

### ❤️ Thank You

- Craig Smitham

## 0.27.5 (2026-08-15)

### 🚀 Features

- Make extension visibility declarative and remove superseded pre-launch compatibility paths.
- Make pack publication selection explicit and provide truthful, convergent recovery after partial publication.

### ❤️ Thank You

- Craig Smitham

## 0.27.4 (2026-08-14)

### 🩹 Fixes

- Preserve each workspace's authored version constraint when a targeted update advances its accepted Registry resolution. ([2b9429cb](https://github.com/agentxm/axm/commit/2b9429cb))

### ❤️ Thank You

- Test @osintorg

## 0.27.3 (2026-08-14)

### 🩹 Fixes

- Drain buffered CLI output before exiting so large machine-readable responses remain complete. ([2c4b2b10](https://github.com/agentxm/axm/commit/2c4b2b10))
- Run repository Git-hook lint with the source-tree CLI so a release can validate its newly stamped bundled skill.

### ❤️ Thank You

- Test @osintorg

## 0.27.2 (2026-08-14)

### 🩹 Fixes

- Preserve official AXM skill release-age holdbacks when historical compatibility probes are unavailable. ([ac2315e9](https://github.com/agentxm/axm/commit/ac2315e9))
- Use restricted credential storage for source-mode Bun runs so registry operations do not block on macOS Keychain authorization. ([8cd51f76](https://github.com/agentxm/axm/commit/8cd51f76))

### ❤️ Thank You

- Test @osintorg

## 0.27.1 (2026-08-14)

### 🩹 Fixes

- Report canonical manifest versions for lock-free workspace extensions. ([1ccbb359](https://github.com/agentxm/axm/commit/1ccbb359))

### ❤️ Thank You

- Test @osintorg

## 0.27.0 (2026-08-14)

### ⚠️ Breaking Changes

- Make workspace state recoverable from settings and immutable external lock resolutions. ([3601fa39](https://github.com/agentxm/axm/commit/3601fa39))

### ❤️ Thank You

- Test @osintorg

## 0.26.7 (2026-08-13)

### 🚀 Features

- Add a global directory selector for targeting workspaces from any invocation directory.
- Authenticate Registry reads by default and attribute discovery submissions when local credentials are available.

  This removes the published unstable `withAuthRuntime` helper; consumers should use `withRuntime`, which now includes Registry authentication.

- Replace the flat Knowledge search and open commands with a versioned concept-discovery API supporting structured queries, stable identities, bounded evidence, pagination, graph navigation, revision guards, and runtime capabilities.

  The removed commands have no compatibility aliases. Use `axm knowledge concepts search` and `axm knowledge concepts get` instead.

### 🩹 Fixes

- Guide axm help publish to command help and publishing guidance.
- Report truthful agent coverage for retained pack members.
- Preflight complete publication sets before upload and bind browser-issued publish grants to exact candidates.
- Make Knowledge search token-aware, order-independent, and explicit about phrase and literal matching.
- Preserve workspace source authority during pack reinstalls.
- Keep pack dependency ranges current across authoring, linting, status, publish, and Registry diagnostics, with structured safe remediation actions.
- Preserve existing settings key order and untouched formatting during AXM-managed updates.

### ❤️ Thank You

- Craig Smitham

## 0.26.6 (2026-08-12)

### 🩹 Fixes

- Enable publishing custom extension manifest metadata

### ❤️ Thank You

- Craig Smitham

## 0.26.5 (2026-08-12)

### 🩹 Fixes

- Add bounded custom metadata to extension manifests while holding publication behind the Registry activation gate.

### ❤️ Thank You

- Craig Smitham

## 0.26.4 (2026-08-12)

### 🩹 Fixes

- Make Registry update resolution release-age aware

### ❤️ Thank You

- Craig Smitham

## 0.26.3 (2026-08-11)

### 🩹 Fixes

- Upgrade the Effect runtime and generated-client toolchain while preserving CLI and client contracts.

### ❤️ Thank You

- Craig Smitham

## 0.26.2 (2026-08-11)

### 🚀 Features

- Add authoritative publish visibility preflight and conditional Registry uploads.
- Unify plan-bearing mutations behind candidate-bound consent, policy overrides, freshness checks, and local rollback.

### ❤️ Thank You

- Craig Smitham

## 0.26.1 (2026-08-11)

### 🚀 Features

- Remove expired CLI, shared-kernel, and lockfile compatibility surfaces. Upgrade
  JSON consumers should use `recommendedCommand` and `executedCommands`; update
  selectors should use `--name`; version-resolution consumers should use
  `targetVersion` and `versionRelation`. Regenerate stale lockfile receipts with
  `axm lint --fix` so Registry pack members carry `source` and `integrity`.

- Add managed extension forking and native extension import workflows.
- Add the shared schema for authoritative publish visibility results.

### 🩹 Fixes

- Accept OKF resource URLs, contained paths, and provenance scope descriptions while diagnosing escaping and missing targets.
- Expose complete parsed OKF frontmatter from machine-readable Knowledge open output while preserving search and human output.
- Include `--yes` and a shell-runnable semantic retry in confirmation-required
  errors while suppressing commands that would disclose protected values.

- Uninstall workspace-authored packs by bare name or fully qualified identity,
  with owner-safe selection, transactional drift protection, and explicit empty
  preview output.

- Add selectable workspace and Git-index lint views with complete Knowledge diagnostics.

### ❤️ Thank You

- Craig Smitham
- Test

## Unreleased

### ⚠️ Breaking Changes

- Remove expired compatibility surfaces from the CLI and shared kernel.
  `axm upgrade --json` no longer emits `delegatedCommand`; use
  `recommendedCommand` for suggested commands and `executedCommands` for work
  AXM performed. Skill and subagent updates now accept only `--name` for target
  selection; replace `--skill` and `--subagent` update flags with `--name`.
  `VersionResolutionResult` no longer exposes `remoteVersion` or `isStale`; use
  `targetVersion` and `versionRelation`. The unused
  `DateTimeUtcFromDateSchema` export is removed.
- Require canonical lockfile receipts. Lock entries no longer accept
  `retainedByPack`, and resolved Registry pack members must include
  `source: registry` and `integrity`. Run `axm lint --fix` to regenerate stale
  receipts from workspace declarations. Pack retention remains derived from
  installed pack member maps; remove any `workspace/packs-members-retained`
  lint override from settings. Custom `ExtensionManager` implementations must
  now provide `removeTrustEntry` so full uninstall always retires trust state.

## 0.26.0 (2026-08-08)

### ⚠️ Breaking Changes

- Add selection-aware bulk publishing and replace axm outdated with filtered cross-type axm list.

### ❤️ Thank You

- Craig Smitham

## 0.25.8 (2026-08-08)

### 🩹 Fixes

- Improve workspace reconciliation reliability, atomic agent changes, and installed skill state recovery.

### ❤️ Thank You

- Craig Smitham

## 0.25.7 (2026-08-08)

### 🩹 Fixes

- Recognize Codex TOML subagent projections during workspace observation and avoid false stale reports when no native subagent or MCP target is configured. ([e932b38d](https://github.com/agentxm/axm/commit/e932b38d))

### ❤️ Thank You

- Craig Smitham
- Test @osintorg

## 0.25.6 (2026-08-08)

### 🚀 Features

- Improve Knowledge discovery and cross-extension reference guidance ([#130](https://github.com/agentxm/axm/pull/130))

### ❤️ Thank You

- Craig Smitham
- Test @osintorg

## 0.25.5 (2026-08-07)

### 🩹 Fixes

- Recognize workspace-authored packs when validating recommended pack retention. ([1eb9afa9](https://github.com/agentxm/axm/commit/1eb9afa9))

### ❤️ Thank You

- Craig Smitham
- Test @osintorg

## 0.25.4 (2026-08-07)

### 🚀 Features

- Lint the exact staged Git workspace and document safe hook integration. ([#119](https://github.com/agentxm/axm/pull/119))

### 🩹 Fixes

- Refresh dependencies and runtime pins. ([e1a781db](https://github.com/agentxm/axm/commit/e1a781db))

### ❤️ Thank You

- Craig Smitham
- Test @osintorg

## 0.25.3 (2026-08-07)

### 🩹 Fixes

- Ensure failed publish machine output emits exactly one result document.

### ❤️ Thank You

- Craig Smitham
- Test

## 0.25.2 (2026-08-07)

### 🩹 Fixes

- Order selected pack dependencies before packs and formalize machine-output detection.

### ❤️ Thank You

- Craig Smitham
- Test

## 0.25.1 (2026-08-07)

### 🚀 Features

- Make setup initialization-only, apply coding-agent membership with owned artifacts atomically, reconcile Rules instruction ownership in fail-closed transactions, make sync a single fail-closed preview/apply plan with targeted MCP drift recovery, apply each pack with its complete member graph as one rollback-safe lifecycle transition, render active Knowledge as a canonical instruction-table index without duplicate projections, make publish preflight the full selection before fail-fast immutable uploads with explicit verification and backfill policies, consistently isolate installed state by project/user scope while keeping authoring project-only, and simplify the CLI to one version command, conventional verbosity flags, and intention-revealing override controls.
  Enforce the same capability-derived lifecycle, preview, transaction, idempotency, scope, and pack-reachability postconditions across every extension type.

### ❤️ Thank You

- Craig Smitham
- Test

## 0.25.0 (2026-08-07)

### 🚀 Features

- Add configurable Knowledge projections with transactional lifecycle and lock-backed sync. ([#23](https://github.com/agentxm/axm/pull/23))
- Make extension enable and disable atomic across every extension type and remove generic activation force bypasses. ([#106](https://github.com/agentxm/axm/pull/106))
- Replace extension ignore state and per-type prune commands with one preview-first, ownership-safe prune workflow. ([#105](https://github.com/agentxm/axm/pull/105))

### 🩹 Fixes

- Add recovery for relocated workspace-authored extensions ([#90](https://github.com/agentxm/axm/pull/90))
- fix: correctness fixes across source hashing, logout, locator installs, autocomplete, and more ([#33](https://github.com/agentxm/axm/pull/33))

### ⚠️ Breaking Changes

- Remove command and context-files extension types across schemas, workflows, documentation, and the CLI. ([52d5ff21](https://github.com/agentxm/axm/commit/52d5ff21))

### ❤️ Thank You

- Claude Opus 4.8 (1M context)
- Craig Smitham
- Test @osintorg

## 0.24.15 (2026-08-04)

### 🩹 Fixes

- Publish included pack dependencies before the pack and verify existing versions on retry.

### ❤️ Thank You

- Craig Smitham

## 0.24.14 (2026-08-04)

### 🩹 Fixes

- Add complete pack enable, disable, and update lifecycle parity

### ❤️ Thank You

- Craig Smitham

## 0.24.13 (2026-08-04)

### 🩹 Fixes

- Harden first-publish owner validation, locator parsing, MCP install artifacts, and recovery guidance.

### ❤️ Thank You

- Craig Smitham

## 0.24.12 (2026-08-04)

### 🩹 Fixes

- Harden MCP config projection, inspection, and scoped disable behavior.

### ❤️ Thank You

- Craig Smitham

## 0.24.11 (2026-08-04)

### 🩹 Fixes

- Add resumable, machine-readable device login for non-interactive AXM workflows.

### ❤️ Thank You

- Craig Smitham

## 0.24.10 (2026-08-01)

### 🩹 Fixes

- Harden device-code login and client identification.

### ❤️ Thank You

- Craig Smitham

## 0.24.9 (2026-07-31)

### 🩹 Fixes

- Release the bundled AXM skill in lockstep with the CLI.

### ❤️ Thank You

- Craig Smitham

## 0.24.8 (2026-07-31)

### 🩹 Fixes

- Normalize Windows installer path aliases in release verification.

### ❤️ Thank You

- Craig Smitham

## 0.24.7 (2026-07-31)

### 🩹 Fixes

- Improve native installers with actionable PATH guidance and reliable cmd.exe failure propagation.

### ❤️ Thank You

- Craig Smitham

## 0.24.6 (2026-07-31)

### 🩹 Fixes

- Recognize Windows script installations when the runtime reports alternate executable paths or inherits package-manager environment state.

### ❤️ Thank You

- Craig Smitham

## 0.24.5 (2026-07-31)

### 🩹 Fixes

- Isolate authored-drift E2E workspaces and transient Nx invocation state from
  shared agent and CI runner state.

### ❤️ Thank You

- Craig Smitham

## 0.24.4 (2026-07-31)

### 🩹 Fixes

- Make login strategy tests deterministic in CI.

### ❤️ Thank You

- Craig Smitham

## 0.24.3 (2026-07-31)

### 🚀 Features

- Standardize machine-readable command payloads under result and align ok with exit status.
- Make login transparent and recoverable across browser, headless, device-code, quiet, and machine-readable flows.

### 🩹 Fixes

- Preserve absolute paths in lint findings outside the workspace root.
- Treat workspace-authored edits as publishable advisories while preserving trusted-source drift blockers.
- Report coding-agent install coverage, remediate zero-agent workspaces, and keep retired agents opt-in.
- Keep user-scope agent discovery and instruction sync out of home-directory and cloud-storage traversal.
- Detect Windows script installations across canonical path spellings and PowerShell metadata encodings.

### ❤️ Thank You

- Craig Smitham

## 0.24.2 (2026-07-30)

### 🩹 Fixes

- Compute the Windows installer's SHA-256 verification through .NET ([82e6ec48](https://github.com/agentxm/axm/commit/82e6ec48))
  (`System.Security.Cryptography.SHA256`) instead of the `Get-FileHash`
  cmdlet, which can fail to resolve in minimal PowerShell environments
  without `PSModulePath`/`ProgramFiles`. Completes the checksum-verified
  install path introduced alongside `SHA256SUMS` release assets.

### ❤️ Thank You

- Claude Fable 5
- Craig Smitham

## 0.24.1 (2026-07-30)

### 🩹 Fixes

- Fix the Windows installer's checksum verification: the SHA256SUMS accumulator ([e3c0425f](https://github.com/agentxm/axm/commit/e3c0425f))
  shadowed PowerShell's automatic `$Matches` variable (variable names are
  case-insensitive), so every checksum-verified install failed with "A hash
  table can only be added to another hash table". First surfaced by the
  cli-v0.24.0 installer verification; npm, Homebrew, and macOS/Linux script
  installs were unaffected.

### ❤️ Thank You

- Claude Fable 5
- Craig Smitham

## 0.24.0 (2026-07-30)

### ⚠️ Breaking Changes

- Align the CLI with Effect v4 beta.101 idioms. Built-in global flags are now ([#6769](https://github.com/agentxm/axm/issues/6769), [#51](https://github.com/agentxm/axm/issues/51))
  filtered through `CliConfig.layer({ builtIns })` instead of mutating
  `GlobalFlag.BuiltIns`; `--verbose`/`--debug` connect to Effect's minimum
  log-level channel; browser/clipboard and agent-CLI subprocess spawns run
  through Effect's `ChildProcessSpawner`; eight temp-file-and-rename writers
  share one `writeFileAtomic` helper with a concurrent-writer test; the
  generated registry client decodes server-sent event streams correctly
  (post-processed while Effect-TS/effect#6769 is open); and empty environment
  values follow current `Config` semantics (`AXM_USER_HOME=""` now falls back
  to the home directory).

- Make `axm upgrade` transactional and installation-method aware. Release selection now follows pagination, chooses the highest stable CLI semver, and requires platform binaries plus `SHA256SUMS`; script installs verify integrity and exact versions before replacement and roll back failed replacements; npm, pnpm, Yarn Classic, and Homebrew upgrades delegate only through the owning manager. The `axm upgrade --json` result is intentionally breaking: `resultStatus`, nullable version fields, structured verification and mutation state, `executedCommands`, and `recommendedCommand` are authoritative, while `delegatedCommand` remains for one deprecation window. ([d496010f](https://github.com/agentxm/axm/commit/d496010f))

### ❤️ Thank You

- Claude Fable 5
- Craig Smitham
- Test @songkang666

## 0.23.0 (2026-07-29)

### 🚀 Features

- Close the Wave 0 extension-type parity gaps: register files, rule, hook, and knowledge reconciliation adapters (derived with the per-agent adapters from one factory) so corrupt-lockfile recovery no longer silently drops registry- and git-sourced declarations; retain pack-required subagents and knowledge bundles on uninstall via exhaustive returning switches; make publish manifest filename and schema policy total over every extension type so knowledge and rule manifests resolve instead of failing; replace the raw control byte in the hook manager with its unicode escape and gate the source tree with axm:verify-source-hygiene. ([c0e54b3f](https://github.com/agentxm/axm/commit/c0e54b3f))
- Close the Wave 1 extension-type parity gaps (AXM-985): root `axm install`, `axm update`, and `axm sync` now act on configured knowledge bundles through a collector table that is total over installable types; `axm outdated` reports registry currency for files, rules, hooks, and knowledge with no empty default arm; publish enforces semver monotonicity on the live path (`--allow-older` bypass) and refuses archives containing `node_modules/`, `.git/`, or `.env*` plus oversized archives before upload (`--allow-unsafe-archive` bypass; clean archives stay byte-identical); unknown top-level keys in settings and the lockfile now decode, survive every write value-identically, and are reported by the new `workspace/settings-keys-recognized` lint rule at error severity, while invalid settings values fail as validation (exit 9) naming the offending key instead of internal (exit 10); every shipped help topic, the bundled AXM skill, and all suggested commands now resolve against the live command tree, enforced by a freshness test (`skills fork` → `copy`, `context` → `files`, phantom `axm rules install` and `axm sources add|list` guidance removed); knowledge verbs emit exactly one JSON document with enable/disable riding the plan model and `knowledge lint` exiting 1 on findings; `axm agents remove` cleans managed MCP entries and hook regions; per-type uninstall accepts `--scope`; `axm files prune` and `axm hooks prune` preview by default (`--yes` applies); and `axm mcps install --env` is repeatable with the dead per-command `--non-interactive` flag removed. ([4994933e](https://github.com/agentxm/axm/commit/4994933e))
- Derive the extension-type system from one table (AXM-985 W3): EXTENSION_TYPE_TABLE is the single source of truth for type naming and the five capability axes (distribution, placement, governs, installInputs, workspaceCapability), with PerAgentType/WorkspaceType/RegistryType/InputType/BodyGovernedType derived and exact-membership-pinned in both directions; every catalog entry now carries a decided standard (Open Knowledge Format added to STANDARDS) and doc links distinct from the governing standard's url, enforced by schema checks; publish and version type policies are total Records over every extension type (rule stays non-publishable, files/rule/knowledge stay non-versionable, as recorded capability gaps); and the duplicate pack-inclusive CatalogExtensionTypeSchema export on the agent-capabilities subpath is removed — import the 8-member schema from unstable/extension-types instead. ([c0f64d41](https://github.com/agentxm/axm/commit/c0f64d41))
- Open rule publishing end to end (AXM-985 W6 PR11): rule joins PUBLISHABLE_TYPES, the publish lint gate evaluates the rule manifest catalog, axm rules publish is registered, and the e2e matrices drive the full scaffold-publish-install round trip for rules over both file and HTTP registries. Verified against the deployed registry, which routes the rule type and returns the current problem-details contract. The parity exemption ledger is now empty: every catalog extension type meets every mechanically verified obligation. ([2eb9ff40](https://github.com/agentxm/axm/commit/2eb9ff40))
- Make workspace reconciliation settings-authoritative with dedicated trust state and complete extension-type parity. ([bd52c8f3](https://github.com/agentxm/axm/commit/bd52c8f3))

### 🩹 Fixes

- Harden timestamp handling end to end: install metadata validates `installedAt` ([d9de43c3](https://github.com/agentxm/axm/commit/d9de43c3))
  as an ISO 8601 UTC timestamp (malformed values are rejected on read instead of
  flowing through as raw strings), token expiry and archive-cache age math use
  DateTime/Duration instead of raw epoch-millisecond arithmetic, the registry
  client generator maps any inline `format: "date-time"` string schema to the
  shared DateTime schema and fails the build if one survives unmapped, and the
  remote registry client no longer re-encodes and re-validates timestamps the
  generated client already decoded. ZIP archive timestamps now serialize the same
  calendar fields in every host timezone, preserving byte-for-byte deterministic
  archives across developer and CI environments.

### ⚠️ Breaking Changes

- Complete the AXM-985 parity program's read-model, lint, CLI-surface, and derived-surface workstreams: all nine extension types have first-class workspace read-model families with a single records.rows(type) accessor; lock entries record advisory sourceHash for every type and packs record resolvedKnowledge members; files/hooks/knowledge gain ignore configuration; rule and knowledge get full five-rule lint manifest catalogs, hook rules evaluate in axm lint, knowledge publishes through the lint gate, and four workspace/mcp-server-* rule ids shard to workspace/mcps-* (breaking — rename lint.rules keys); axm lint --fix --json emits one schema-backed document (breaking); the rules group gains the full verb set with instruction-file management re-verbed to axm rules instructions (breaking) and axm mcps get renamed to axm mcps show with a uniform {item, agents} document shared by every type's new show verb (breaking); update selectors, installed-identifier resolution, entity keys, SubjectType, and plan artifact vocabulary all derive from the extension type table; agent capability slots key on the per-agent axis with accurate native-scope refusals, agent lifecycle surfacing, and an axm agents capabilities verb; knowledge gets a prose help topic, prose type enumerations generate from the catalog under generate:check, publish supports an opt-in manifest-declared archive ignore (default byte-identical), and the e2e matrix drives publish-and-install rows for every type over both file and HTTP registries. The parity exemption ledger shrank from fifteen seeded debt rows to one (rule's e2e install row, gated on rule publishing). ([531cad1c](https://github.com/agentxm/axm/commit/531cad1c))

### ❤️ Thank You

- Claude Fable 5
- Craig Smitham
- Test @songkang666

## 0.22.14 (2026-07-28)

### 🚀 Features

- Adopt Effect DateTime.Utc as the canonical in-memory timestamp: DateTimeUtcSchema replaces IsoDateTimeStringSchema and DateFromIsoDateTimeStringSchema (wire format unchanged), DateTimeUtcFromDateSchema covers legacy Date edges, and auth, lockfile, registry, and workspace surfaces now expose DateTime.Utc values. ([33c3b85d](https://github.com/agentxm/axm/commit/33c3b85d))

### 🩹 Fixes

- Make a corrupt or missing lockfile recoverable: reconciliation defers unresolved declarations instead of failing, lockfile reads degrade ahead of recovery, `axm sync` reconciles, and read-only commands report declared state. ([#58](https://github.com/agentxm/axm/pull/58))

### ❤️ Thank You

- Claude Fable 5
- Craig Smitham
- Test @songkang666

## 0.22.13 (2026-07-25)

### 🩹 Fixes

- Align AXM with the registry public OpenAPI contract and remove the retired maintainer command. ([9e4af470](https://github.com/agentxm/axm/commit/9e4af470))

### ❤️ Thank You

- Craig Smitham

## 0.22.12 (2026-07-25)

### 🩹 Fixes

- Remove legacy compatibility paths and require canonical lockfile, registry identity, workspace layout, and manifest contracts. ([ccbddf7a](https://github.com/agentxm/axm/commit/ccbddf7a))

### ❤️ Thank You

- Craig Smitham
- Test @songkang666

## 0.22.11 (2026-07-25)

### 🩹 Fixes

- Upgrade Effect to 4.0.0-beta.101 and refresh the OpenAPI generator patch. ([f955d4fc](https://github.com/agentxm/axm/commit/f955d4fc))

### ❤️ Thank You

- Craig Smitham

## 0.22.10 (2026-07-24)

### 🩹 Fixes

- Re-verify publish.yml after reverting it to Corepack (Windows install-verify fix); no functional changes. ([#46](https://github.com/agentxm/axm/pull/46), [#45](https://github.com/agentxm/axm/issues/45))

### ❤️ Thank You

- Claude Opus 4.8 (1M context)
- Craig Smitham

## 0.22.9 (2026-07-24)

### 🩹 Fixes

- Release CI/CD toolchain hardening (mise.toml composite); re-cut after a dropped GitHub Actions push event on 0.22.8. ([#43](https://github.com/agentxm/axm/pull/43))

### ❤️ Thank You

- Claude Opus 4.8 (1M context)
- Craig Smitham

## 0.22.8 (2026-07-24)

> **Not published.** A GitHub Actions degradation dropped the push event for
> this release commit, so CI never ran and no binaries were produced. Version
> 0.22.8 was skipped and re-cut as 0.22.9. There is no `0.22.8` on npm or in
> the GitHub releases; the change below shipped in 0.22.9.

### 🩹 Fixes

- Harden CI/CD: source host toolchain from mise.toml via a composite action (no functional changes). ([#39](https://github.com/agentxm/axm/pull/39))

### ❤️ Thank You

- Claude Opus 4.8 (1M context)
- Craig Smitham

## 0.22.7 (2026-07-22)

### 🩹 Fixes

- fix(cli-runtime): redact CLI argument/flag values from telemetry ([#25](https://github.com/agentxm/axm/pull/25))
- fix(registry,publish): harden untrusted archive ingest against zip slip and zip bombs ([#24](https://github.com/agentxm/axm/pull/24))
- fix(subagents): relativize rendered paths so disable does not crash on absolute paths ([#26](https://github.com/agentxm/axm/pull/26))
- fix(core): route MCP-config and registry-index parse/decode failures through typed errors ([#27](https://github.com/agentxm/axm/pull/27))
- fix(core): make settings/build-store/credential/lockfile writes durable ([#28](https://github.com/agentxm/axm/pull/28))
- fix(core): surface swallowed install/uninstall/materialization/read errors ([#29](https://github.com/agentxm/axm/pull/29))
- fix(packs): prevent unpack member loss, pack-removal rollback, and shared-dep leaks ([#31](https://github.com/agentxm/axm/pull/31))
- fix(core): serialize concurrent MCP/hook config writes and lock stealing ([#30](https://github.com/agentxm/axm/pull/30))
- fix(managed-files): correct comment prefixes, lenient markers, CRLF, precise cleanup ([#32](https://github.com/agentxm/axm/pull/32))
- chore(deps): upgrade Effect to 4.0.0-beta.100 ([e376c4ff](https://github.com/agentxm/axm/commit/e376c4ff))

### ❤️ Thank You

- Claude Opus 4.8 (1M context)
- Craig Smitham
- Test @songkang666

## 0.22.6 (2026-07-16)

### 🚀 Features

- Make lockfile v3 shared-only and derive agent materialization state locally ([#10](https://github.com/agentxm/axm/pull/10))

### 🩹 Fixes

- Harden browser authorization callback and install verification coverage ([#7](https://github.com/agentxm/axm/pull/7))
- Document the frozen lockfile v2 format boundary ([#9](https://github.com/agentxm/axm/pull/9))
- Make unchanged lockfile updates idempotent ([#8](https://github.com/agentxm/axm/pull/8))
- Publish private extensions atomically ([#11](https://github.com/agentxm/axm/pull/11))

### ❤️ Thank You

- Craig Smitham
- Test @songkang666

## 0.22.5 (2026-07-15)

### 🩹 Fixes

- Allow explicitly agent-scoped skills to pass workspace lint without requiring a synthetic universal target. ([d8360577](https://github.com/agentxm/axm/commit/d8360577))

### ❤️ Thank You

- Craig Smitham

## 0.22.4 (2026-07-15)

### 🩹 Fixes

- Preserve shared skill target paths when narrowing an extension to explicit agents. ([e9e09ff6](https://github.com/agentxm/axm/commit/e9e09ff6))

### ❤️ Thank You

- Craig Smitham

## 0.22.3 (2026-07-15)

### 🩹 Fixes

- Upgrade the AXM release workflow to setup-bun 2.2.0 and its Node 24 action runtime. ([46fd4e9e](https://github.com/agentxm/axm/commit/46fd4e9e))

### ❤️ Thank You

- Craig Smitham

## 0.22.2 (2026-07-15)

### 🩹 Fixes

- Upgrade the AXM toolchain and runtime dependencies, including Nx 23, TypeScript 6, Vite 8, and Vitest 4. ([73233452](https://github.com/agentxm/axm/commit/73233452))

### ❤️ Thank You

- Craig Smitham

## 0.22.1 (2026-07-15)

### 🩹 Fixes

- Complete Knowledge publishing and lifecycle commands, and strengthen Open Knowledge Format safety and conformance linting. ([2ba53759](https://github.com/agentxm/axm/commit/2ba53759))

### ❤️ Thank You

- Craig Smitham

## 0.22.0 (2026-07-15)

### 🚀 Features

- Add capability-targeted extensions and Open Knowledge Format bundles ([2f8cfc94](https://github.com/agentxm/axm/commit/2f8cfc94))

### ❤️ Thank You

- Craig Smitham

## 0.21.1 (2026-07-15)

### 🩹 Fixes

- Add browser-authorized exact publishing, archive-backed installs, local archive caching, and Effect beta.98 support. ([eabb5b3e](https://github.com/agentxm/axm/commit/eabb5b3e))

### ❤️ Thank You

- Craig Smitham

## 0.21.0 (2026-07-14)

### 🚀 Features

- Track publisher ownership epochs across registry resolution, lockfiles, frozen replay, and updates. ([8ae307a6](https://github.com/agentxm/axm/commit/8ae307a6))

### ❤️ Thank You

- Craig Smitham

## 0.20.1 (2026-07-10)

### 🩹 Fixes

- Fix workspace pack dependency lint for authored members ([e3cb3409](https://github.com/agentxm/axm/commit/e3cb3409))

### ❤️ Thank You

- Craig Smitham

## 0.20.0 (2026-07-10)

### 🚀 Features

- Add workspace source authority and authored publishing ([cccc8762](https://github.com/agentxm/axm/commit/cccc8762))

### ❤️ Thank You

- Craig Smitham

## 0.19.3 (2026-07-09)

### 🩹 Fixes

- Upgrade Effect beta to 4.0.0-beta.94 ([2ebefdcc](https://github.com/agentxm/axm/commit/2ebefdcc))

### ❤️ Thank You

- Craig Smitham

## 0.19.2 (2026-06-27)

### 🩹 Fixes

- Fix update targeting for installed skills, subagents, and commands ([58d39179](https://github.com/agentxm/axm/commit/58d39179))

### ❤️ Thank You

- Craig Smitham

## 0.19.1 (2026-06-19)

### 🩹 Fixes

- Fix Git-hosted skill installs and source freshness reporting ([87c84498](https://github.com/agentxm/axm/commit/87c84498))

### ❤️ Thank You

- Craig Smitham

## 0.19.0 (2026-06-18)

### 🚀 Features

- Upgrade Effect to 4.0.0-beta.84 and refresh the shared kernel. ([f1f13ea5](https://github.com/agentxm/axm/commit/f1f13ea5))

### ❤️ Thank You

- Craig Smitham

## 0.18.0 (2026-06-10)

### 🚀 Features

- Add library installs, MCP manifest schema rename, and lockfile snapshot serialization ([c1a822e3](https://github.com/agentxm/axm/commit/c1a822e3))

### ❤️ Thank You

- Craig Smitham

## 0.17.0 (2026-06-09)

### 🚀 Features

- Add extension grant and maintainer commands, and enforce minimum release age for unattended registry resolution. ([5c63584a](https://github.com/agentxm/axm/commit/5c63584a))

### ⚠️ Breaking Changes

- Rename `rulesConfig.instructions.gitignore` to
  `rulesConfig.instructions.gitignoreAliases`; the old `gitignore` key is no
  longer recognized.

### ❤️ Thank You

- Craig Smitham

## 0.16.2 (2026-06-06)

### 🩹 Fixes

- Extend release installer verification timeout. ([fb8c61f0](https://github.com/agentxm/axm/commit/fb8c61f0))

### ❤️ Thank You

- Craig Smitham

## 0.16.1 (2026-06-06)

### 🩹 Fixes

- Remove pre-launch compatibility shims and repo cruft. ([24b65239](https://github.com/agentxm/axm/commit/24b65239))

### ❤️ Thank You

- Craig Smitham

## 0.16.0 (2026-06-05)

### 🚀 Features

- Model agent capability availability, vendor status, AXM support, and plugin-backed surfaces. ([d961e220](https://github.com/agentxm/axm/commit/d961e220))

### ❤️ Thank You

- Craig Smitham

## 0.15.1 (2026-06-05)

### 🩹 Fixes

- Improve CLI command UX and agent capability detection. ([ea2cb4ac](https://github.com/agentxm/axm/commit/ea2cb4ac))

### ❤️ Thank You

- Craig Smitham

## 0.15.0 (2026-06-03)

### 🚀 Features

- Add extension type capability catalog and align rule/files modeling ([f8c44cb2](https://github.com/agentxm/axm/commit/f8c44cb2))

### ❤️ Thank You

- Craig Smitham

## 0.14.1 (2026-06-03)

### 🩹 Fixes

- Migrate the agent capability catalog from YAML generation to typed TypeScript modules. ([9d2d94f5](https://github.com/agentxm/axm/commit/9d2d94f5))

### ❤️ Thank You

- Craig Smitham

## 0.14.0 (2026-06-02)

### 🚀 Features

- Add inline MCP workspace configuration ([677dea16](https://github.com/agentxm/axm/commit/677dea16))

### ❤️ Thank You

- Craig Smitham

## 0.13.2 (2026-06-02)

### 🩹 Fixes

- Add managed hook extension support ([f146505f](https://github.com/agentxm/axm/commit/f146505f))

### ❤️ Thank You

- Craig Smitham

## 0.13.1 (2026-06-01)

### 🩹 Fixes

- Document FSL license terms. ([56d0d8f1](https://github.com/agentxm/axm/commit/56d0d8f1))

### ❤️ Thank You

- Craig Smitham

## 0.13.0 (2026-05-30)

### ❤️ Thank You

- Claude Opus 4.7 (1M context)
- Craig Smitham

## 0.12.3 (2026-05-26)

### 🩹 Fixes

- Update registry client for visibility-only extension discovery. ([7a7e0fdb](https://github.com/agentxm/axm/commit/7a7e0fdb))

### ❤️ Thank You

- Craig Smitham

## 0.12.2 (2026-05-25)

### 🩹 Fixes

- Publish the `mcps` registry segment rename in the shared kernel. ([9f7df489](https://github.com/agentxm/axm/commit/9f7df489))

### ❤️ Thank You

- Craig Smitham

## 0.12.1 (2026-05-21)

### 🚀 Features

- Move agent instruction-file drift checks and repairs into `axm lint` and `axm lint --fix`; remove `axm agents instructions doctor` and `axm agents instructions sync`.

### 🩹 Fixes

- Rename context files extension type to context. ([09334bd9](https://github.com/agentxm/axm/commit/09334bd9))

### ❤️ Thank You

- Craig Smitham

## 0.12.0 (2026-05-19)

### ❤️ Thank You

- Craig Smitham

## 0.11.3 (2026-05-19)

### 🩹 Fixes

- Complete skills, subagents, and commands capability data for codex, cursor, gemini-cli, github-copilot, and windsurf; clarify standard vs bridged support semantics in the catalog schema. ([8ce55559](https://github.com/agentxm/axm/commit/8ce55559))

### ❤️ Thank You

- Claude Opus 4.7 (1M context)
- Craig Smitham

## 0.11.2 (2026-05-16)

### 🩹 Fixes

- Add managed file banners to rendered AXM artifacts. ([9f836c4d](https://github.com/agentxm/axm/commit/9f836c4d))

### ❤️ Thank You

- Craig Smitham

## 0.11.1 (2026-05-16)

### 🩹 Fixes

- Fix pack publish help text and add contextual help-topic footers. ([c3936bd8](https://github.com/agentxm/axm/commit/c3936bd8))

### ❤️ Thank You

- Craig Smitham

## 0.11.0 (2026-05-16)

### 🚀 Features

- Add universal agent skill targeting, publish lint gates, CLI help topic refinements, upgrade behavior improvements, and telemetry error classification. ([05aa56bc](https://github.com/agentxm/axm/commit/05aa56bc))
- Model the universal skills directory as an always-on `universal` materialization
  target. Existing workspaces populate `.agents/skills/` on the next sync.

### ❤️ Thank You

- Craig Smitham

## 0.10.1 (2026-05-16)

### 🩹 Fixes

- Update registry discovery contracts and CLI suggested actions. ([dbd5869a](https://github.com/agentxm/axm/commit/dbd5869a))

### ❤️ Thank You

- Craig Smitham

## 0.10.0 (2026-05-15)

### 🚀 Features

- Add package extension help, publish links, companion version ranges, and universal skill artifact handling ([3e55c4eb](https://github.com/agentxm/axm/commit/3e55c4eb))

### ❤️ Thank You

- Craig Smitham

## 0.9.0 (2026-05-14)

### 🚀 Features

- Add npm-style repository and bugs manifest metadata support. ([340981b8](https://github.com/agentxm/axm/commit/340981b8))

### ❤️ Thank You

- Craig Smitham

## 0.8.0 (2026-05-14)

### 🚀 Features

- Add companion package examples, axm-link dev tooling, subagent dependency publishing, and CLI error handling refinements. ([ede2520f](https://github.com/agentxm/axm/commit/ede2520f))

### ❤️ Thank You

- Craig Smitham

## 0.7.4 (2026-05-13)

### 🩹 Fixes

- Improve AXM interactive output, login handling, and Node runtime compatibility. ([72eb1046](https://github.com/agentxm/axm/commit/72eb1046))

### ❤️ Thank You

- Craig Smitham

## 0.7.3 (2026-05-12)

### 🩹 Fixes

- Keep the publish lint entrypoint free of workspace lint config side effects. ([b32f36dd](https://github.com/agentxm/axm/commit/b32f36dd))

### ❤️ Thank You

- Craig Smitham

## 0.7.2 (2026-05-12)

### 🩹 Fixes

- Add a publish-focused lint entrypoint so registry consumers avoid the workspace lint barrel. ([06bdcb18](https://github.com/agentxm/axm/commit/06bdcb18))

### ❤️ Thank You

- Craig Smitham

## 0.7.1 (2026-05-12)

### 🩹 Fixes

- Release package-manager upgrade support, Windows install updates, and CI-stable lint fix verification. ([230cfd40](https://github.com/agentxm/axm/commit/230cfd40))

### ⚠️ Breaking Changes

- Windows script installs now use `%USERPROFILE%\.axm\bin\axm.exe`. Users with
  a prior `%LOCALAPPDATA%\axm\` install should re-run the install script, then
  remove the old directory and PATH entry manually.

### ❤️ Thank You

- Craig Smitham

## 0.7.0 (2026-05-12)

### 🚀 Features

- Add package-manager upgrade support and update Windows install behavior. ([9fa6fc50](https://github.com/agentxm/axm/commit/9fa6fc50))

### ❤️ Thank You

- Craig Smitham

## 0.6.2 (2026-05-12)

### 🩹 Fixes

- Build release binaries on native CI runners. ([dc6c07f8](https://github.com/agentxm/axm/commit/dc6c07f8))

### ❤️ Thank You

- Craig Smitham

## 0.6.1 (2026-05-12)

### 🩹 Fixes

- Consolidate CLI auth endpoints and PKCE login flow. ([d185a689](https://github.com/agentxm/axm/commit/d185a689))

### ❤️ Thank You

- Craig Smitham

## 0.6.0 (2026-05-12)

### 🚀 Features

- Add settings ignore configuration and companion package guidance. ([834c8a60](https://github.com/agentxm/axm/commit/834c8a60))

### ❤️ Thank You

- Craig Smitham

## 0.5.3 (2026-05-11)

### 🩹 Fixes

- Refine CLI parsing, setup guidance, and help documentation. ([86a6b715](https://github.com/agentxm/axm/commit/86a6b715))

### ❤️ Thank You

- Craig Smitham

## 0.5.2 (2026-05-09)

### 🩹 Fixes

- Publish shared kernel updates for AgentXM consumers ([6257ec7f](https://github.com/agentxm/axm/commit/6257ec7f))

### ⚠️ Breaking Changes

- Pack manifests are now named `pack.json` and use
  `https://axm.sh/schemas/pack.schema.json`; previous pack manifest
  filenames/schema URLs are no longer supported.

### ❤️ Thank You

- Craig Smitham

## 0.5.1 (2026-05-09)

### 🩹 Fixes

- Update Effect dependencies to beta.64 ([172f0fcc](https://github.com/agentxm/axm/commit/172f0fcc))

### ⚠️ Breaking Changes

- Command frontmatter now renders verbatim. AXM no longer translates portable
  field names such as `argumentHint` to `argument-hint` or `allowedTools` to
  `allowed-tools`; write the target agent's native key, or use
  `agentOverrides.<agent-id>` for per-agent shape changes.
- Command `agentOverrides` now use RFC 7396 merge-patch semantics, matching
  subagents: objects merge recursively, `null` deletes keys, arrays replace
  wholesale, and primitive values replace.

### ❤️ Thank You

- Craig Smitham

## 0.5.0 (2026-05-06)

### 🚀 Features

- Add extension view and version commands, owner-based settings, and AXM naming updates ([4e01c0f4](https://github.com/agentxm/axm/commit/4e01c0f4))

### ❤️ Thank You

- Craig Smitham

## 0.4.5 (2026-04-24)

### 🩹 Fixes

- Ship `install.cmd` from `@agentxm/client-core` so `axm.sh` can host the Windows ([01567596](https://github.com/agentxm/axm/commit/01567596))
  CMD installer, and refresh the managed `@agentxm/skills/axm` guidance for the
  current CLI surface and failure-handling/accessibility rules.

### ❤️ Thank You

- Craig Smitham

## 0.4.4 (2026-04-24)

### 🩹 Fixes

- Fix skill-content vs package-root accessor mismatch in lint engine ([#3](https://github.com/agentxm/axm/pull/3))

### ❤️ Thank You

- Claude Opus 4.7 (1M context)
- Craig Smitham

## 0.4.3 (2026-04-24)

### 🩹 Fixes

- Ship package metadata and published package docs for axm CLI artifacts ([a5b705d5](https://github.com/agentxm/axm/commit/a5b705d5))

### ❤️ Thank You

- Craig Smitham

## 0.4.2 (2026-04-24)

### 🩹 Fixes

- Publish persistent-install guidance in @agentxm/client-core site content. ([327fdf19](https://github.com/agentxm/axm/commit/327fdf19))

### ❤️ Thank You

- Craig Smitham

## 0.4.1 (2026-04-24)

### 🩹 Fixes

- Ship install.ps1 in @agentxm/client-core for axm.sh public route ([d6156416](https://github.com/agentxm/axm/commit/d6156416))

### ❤️ Thank You

- Craig Smitham

## 0.4.0 (2026-04-23)

### 🚀 Features

- Rename install.md to lowercase and align the public install URL ([c56377df](https://github.com/agentxm/axm/commit/c56377df))

### ❤️ Thank You

- Craig Smitham

## 0.3.3 (2026-04-23)

### 🩹 Fixes

- Refine lint workflows, add prune, and polish CLI help output. ([6bb0fe9c](https://github.com/agentxm/axm/commit/6bb0fe9c))

### ❤️ Thank You

- Craig Smitham

## 0.3.2 (2026-04-21)

### 🩹 Fixes

- Refresh generated public schemas from source ([468ce476](https://github.com/agentxm/axm/commit/468ce476))

### ❤️ Thank You

- Craig Smitham

## 0.3.1 (2026-04-21)

### 🩹 Fixes

- Honor AXM_USER_HOME in user-scope workspaces ([48bef952](https://github.com/agentxm/axm/commit/48bef952))

### 🚀 Features

- # Lint engine + `axm lint` command (shared kernel + CLI)

  ## Breaking changes
  - **`axm doctor` removed.** Replaced by `axm lint`. The new command
    evaluates the same workspace invariants (plus per-extension rules) and
    produces structured `LintFinding` values with rule ids, severities, and
    messages. Running the old name now fails with an unknown-command error —
    there is no deprecation shim. Migration: `axm doctor` → `axm lint`
    (`--json` for machine output, `--strict` to fail on warnings,
    `--scope user` to lint the user-scope workspace).
  - **`axm sync` removed.** Replaced by `axm lint --fix`. Autofixable findings
    declare a per-extension `Operation` suggestion; `--fix` collects those,
    feeds them through `resolvePlan` / `applyPlan`, and applies
    non-interactively. Running the old name now fails with an unknown-command
    error. Migration: `axm sync` → `axm lint --fix` (preview with `axm lint`
    alone first).
  - **`WorkspaceSyncBlocker`, `WorkspaceDoctorDiagnosticCode`, and the
    `settings-validation` doctor primitives removed** alongside the CLI
    surfaces. The code paths under
    `packages/core/src/unstable/workspace/doctor/` and
    `packages/core/src/unstable/workspace/sync-workspace.ts` are deleted.
    Consumers should migrate to the rule-based API under
    `@agentxm/client-core/unstable/lint`.

  ## New public surface
  - `@agentxm/client-core/unstable/lint` ships the rule primitives
    (`LintRule<C>`, `LintFinding`, `Severity`), the pure evaluator
    (`evaluateContexts`, `collectFixOperations`), three static rule catalogs
    (`skillRules` — five rules, `packRules` — three rules, `workspaceRules`
    — thirteen rules), rule-context types (`SkillRuleContext`,
    `PackRuleContext`, `WorkspaceRuleContext`), narrow accessors
    (`SkillFileAccessor`, `PackFileAccessor`, `WorkspaceLintAccessor`), VFT-
    and platform-backed accessor implementations, `WorkspaceIndex`, and the
    `LintConfig` schema surfaced under `settings.lint.rules`.
  - Plan pipeline primitives (`Plan`, `resolvePlan`, `applyPlan`, the
    `OperationHandler` registry) are hoisted to a stable kernel export path so
    registry publish and `axm lint` share the same autofix backbone.
  - `.axm/settings.json` now accepts `lint.rules` with exact rule-id keys
    mapped to `off | info | warn | error`. Workspace overrides affect
    `axm lint` only; the registry publish gate stays platform-canonical.
    Weakening a platform-canonical `error` in `skill/*` or `pack/*` surfaces
    a drift banner on `axm lint` output.
  - `axm lint [--fix] [--scope <project|user>] [--strict] [--json] [<path>]`.
    `--json` is a global flag, not a command-local flag. `--scope user`
    resolves `$AXM_USER_HOME`, falling back to `$HOME/.axm/` (XDG Base
    Directory integration is deferred).

  ## Internal
  - Five v1 skill rules: `skill/skill-md-present`,
    `skill/manifest-present`, `skill/frontmatter-parseable`,
    `skill/manifest-schema-valid`, `skill/manifest-keys-recognized`.
  - Three v1 pack rules: `pack/manifest-present`,
    `pack/manifest-schema-valid`, `pack/manifest-keys-recognized`.
  - Thirteen v1 workspace rules across three families (foundation 5, skills
    install 5, packs install 3) with a determinism harness asserting every
    autofixing rule converges to zero findings after `applyPlan`.

### ❤️ Thank You

- Craig Smitham

## 0.3.0 (2026-04-21)

### 🚀 Features

- Lint engine + axm lint command ([2d7f6954](https://github.com/agentxm/axm/commit/2d7f6954))

### ❤️ Thank You

- Craig Smitham

## 0.2.0 (2026-04-18)

### 🚀 Features

- # doctor check/finding model + settings-validation decoupling ([21fc0223](https://github.com/agentxm/axm/commit/21fc0223))

  ## Breaking changes
  - **`axm doctor` JSON shape is new.** Output is now a `{checks, findings, summary}` structure grouped around user-facing "checks" that emit "findings". The previous flat diagnostics list and the top-level `canSync`, `failed`, and `warned` fields are gone. See the public schema in `packages/cli/src/root/doctor.ts` (`DoctorDataSchema`) and the new public types in `@agentxm/client-core/unstable/workspace`: `Check`, `Finding`, `Action`, `FindingSubject`, `CheckStatus`, `FindingSeverity`, `ReportSummary`, `WorkspaceDoctorReport`.
  - **`WorkspaceSyncBlocker.code` is replaced** by `SettingsEntryBlocker.reason`, a `SettingsEntryBlockerReason` union: `"entry-malformed" | "source-not-found" | "source-multiple-matches" | "source-resolution-failed" | "source-timeout"`. The previous SCREAMING_SNAKE codes from `WorkspaceDoctorDiagnosticCode` (`SKILL_SOURCE_UNRESOLVABLE`, `PACK_ENTRY_INVALID`, etc.) are gone. Blocker reasons are now generic failure reasons; the extension type is captured in `FindingSubject.kind`.
  - **`WorkspaceSyncBlocker.subject` format changed** from e.g. `"skill:name"` to the kind-prefixed `"extension:skill:name"` (flattened from the new `FindingSubject { kind, ref }` pair). The type is still `string`.
  - **`axm doctor` command scope is intentionally reduced on `main` until AXM-203/204/205/206 land.** Doctor currently runs only the `workspace-ready` check with four findings (`directory-missing`, `settings-missing`, `settings-unparseable`, `settings-schema-invalid`). Sub-issues restore functional equivalence with the pre-refactor diagnostics.

  ## New public surface
  - `@agentxm/client-core/unstable/workspace` now exports the check/finding model types and `diagnoseWorkspaceDoctor`.
  - `@agentxm/client-core/unstable/workspace` also exports the new `settings-validation` primitives: `detectSettingsEntryBlockers`, `detectLockfileBlockers`, `SettingsEntryBlocker`, `SettingsEntryBlockerReason`, `LockfileBlocker`, `LockfileBlockerReason`. Per-type configured entry resolvers (`resolveConfiguredSkill`, `resolveConfiguredCommand`, etc.) are exported from the `configured-entry-resolution` module.
  - `sync.ts` no longer imports from `doctor`. Both sync and the future `extensions-installed` doctor check consume `detectSettingsEntryBlockers` from the shared `settings-validation` module.

  ## Internal
  - New internal abstraction `CheckDef` / `DiagnosticDef` + `defineCheck` helper for authoring doctor checks, plus a dependency-cascading runner with skip semantics and stable registration-order output.

### ❤️ Thank You

- Claude Opus 4.6 (1M context)
- Craig Smitham

## 0.1.5 (2026-04-10)

### 🩹 Fixes

- Published the shared-kernel exports for consumers of the versioned packages.

### ❤️ Thank You

- Craig Smitham

## 0.1.4 (2026-04-01)

### 🩹 Fixes

- Add schema-backed JSON output contracts ([2e77ca8d](https://github.com/agentxm/axm/commit/2e77ca8d))

### ❤️ Thank You

- Craig Smitham

## 0.1.3 (2026-04-01)

### 🩹 Fixes

- Strengthen release formatting guardrails and standardize formatting checks ([064cbcc1](https://github.com/agentxm/axm/commit/064cbcc1))

### ❤️ Thank You

- Craig Smitham

## 0.1.2 (2026-04-01)

### 🩹 Fixes

- Fix trusted publishing and tighten auth/update behavior in automation ([f4f1a131](https://github.com/agentxm/axm/commit/f4f1a131))

### ❤️ Thank You

- Craig Smitham

## 0.1.1 (2026-04-01)

### 🩹 Fixes

- Fix installer publishing and show update notices for agent sessions ([fa535e3a](https://github.com/agentxm/axm/commit/fa535e3a))

### ❤️ Thank You

- Craig Smitham

## 0.1.0 (2026-04-01)

### 🚀 Features

- Add self-upgrade command and startup update checks ([51921362](https://github.com/agentxm/axm/commit/51921362))

### ❤️ Thank You

- Craig Smitham

## 0.0.44 (2026-03-31)

### 🩹 Fixes

- Raise scripts test timeout for release tooling ([02e3f528](https://github.com/agentxm/axm/commit/02e3f528))

### ❤️ Thank You

- Craig Smitham

## 0.0.43 (2026-03-31)

### 🩹 Fixes

- Route release workflow scripts through Nx targets ([f345da8b](https://github.com/agentxm/axm/commit/f345da8b))

### ❤️ Thank You

- Craig Smitham

## 0.0.42 (2026-03-31)

### 🩹 Fixes

- Metadata-only patch release to validate release workflow. ([29f49642](https://github.com/agentxm/axm/commit/29f49642))

### ❤️ Thank You

- Craig Smitham

## 0.0.41 (2026-03-31)

### 🩹 Fixes

- Fix release validation by restoring installer verification dependencies and hardening the flaky opencode MCP sync test. ([9e98cd87](https://github.com/agentxm/axm/commit/9e98cd87))

### ❤️ Thank You

- Craig Smitham

## 0.0.40 (2026-03-31)

### 🩹 Fixes

- Fix Windows installer verification and align the release follow-up with CI formatting checks. ([b8c9f84e](https://github.com/agentxm/axm/commit/b8c9f84e))

### ❤️ Thank You

- Craig Smitham

## 0.0.39 (2026-03-31)

### 🩹 Fixes

- Fix installer verification on Windows and skip unnecessary local compile steps. ([ff516d6e](https://github.com/agentxm/axm/commit/ff516d6e))

### ❤️ Thank You

- Craig Smitham

## 0.0.38 (2026-03-31)

### 🩹 Fixes

- Improve release workflow status, gating, and local toolchain setup. ([d18ff954](https://github.com/agentxm/axm/commit/d18ff954))

### ❤️ Thank You

- Craig Smitham

## 0.0.37 (2026-03-31)

### 🩹 Fixes

- Refine release guidance and fix cli-self-upgrade design gaps. ([1975bebd](https://github.com/agentxm/axm/commit/1975bebd))

### ❤️ Thank You

- Craig Smitham

## 0.0.36 (2026-03-31)

### 🩹 Fixes

- Make Binary Smoke depend explicitly on the shared utils build and document the release recovery learnings. ([6732f7e6](https://github.com/agentxm/axm/commit/6732f7e6))

### ❤️ Thank You

- Craig Smitham

## 0.0.35 (2026-03-31)

### 🩹 Fixes

- Fix release tooling bootstrap in clean checkouts and document release process friction. ([d8e83363](https://github.com/agentxm/axm/commit/d8e83363))

### ❤️ Thank You

- Craig Smitham

## 0.0.34 (2026-03-31)

### 🩹 Fixes

- CI and release workflow maintenance updates. ([c55824af](https://github.com/agentxm/axm/commit/c55824af))

### ❤️ Thank You

- Craig Smitham

## 0.0.33 (2026-03-31)

### 🩹 Fixes

- Fix binary smoke CI and complete patch release ([7391b8f6](https://github.com/agentxm/axm/commit/7391b8f6))

### ❤️ Thank You

- Craig Smitham

## 0.0.32 (2026-03-31)

### 🩹 Fixes

- Format e2e boundary scripts and complete patch release ([65a2d870](https://github.com/agentxm/axm/commit/65a2d870))

### ❤️ Thank You

- Craig Smitham

## 0.0.31 (2026-03-31)

### 🩹 Fixes

- Release tooling, verification, and contributor docs improvements ([937a42c6](https://github.com/agentxm/axm/commit/937a42c6))

### ❤️ Thank You

- Craig Smitham
