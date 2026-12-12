/** Public, deterministic mixed workspaces for timing one edit among healthy neighbors. */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { fixtureFailure } from "./observability-contract.js";
import * as EffectRecord from "effect/Record";
import { makeFileRegistry, type FileRegistry } from "@agentxm/registry-client/testing";
import { startLifecycleRegistry } from "./lifecycle-registry.js";

const leafKinds = ["skills", "mcps", "subagents", "rules", "hooks", "knowledge"] as const;
type LeafKind = (typeof leafKinds)[number];
type Kind = LeafKind | "packs";
export type MixedRelease = "current" | "one" | "several" | "membership" | Exclude<Kind, "skills">;
const accepted = "1.0.0";
const advanced = "1.1.0";
const metadataVersion = "1.0.1";
const releaseVersion = (release: MixedRelease) =>
  release === "packs" ? metadataVersion : advanced;
const owner = "@acme";

const identity = (kind: Kind, ordinal: number) => {
  const name = "bench-" + String(ordinal).padStart(3, "0");
  return { kind, name, fqn: owner + "/" + kind + "/" + name };
};
type Identity = ReturnType<typeof identity>;

const shared = identity("skills", 7);
const exclusive = identity("skills", 13);
const otherExclusive = identity("skills", 19);
const packA = identity("packs", 80);
const packB = identity("packs", 81);
const added = identity("skills", 82);
const actionTargets = {
  skills: identity("skills", 1),
  mcps: identity("mcps", 2),
  subagents: identity("subagents", 3),
  rules: identity("rules", 4),
  hooks: identity("hooks", 5),
  knowledge: identity("knowledge", 6),
  packs: packA,
};
const additions = {
  skills: identity("skills", 51),
  mcps: identity("mcps", 52),
  subagents: identity("subagents", 53),
  rules: identity("rules", 54),
  hooks: identity("hooks", 55),
  knowledge: identity("knowledge", 56),
  packs: identity("packs", 57),
};
const newPack = identity("packs", 83);
const mostlyPresent = identity("packs", 84);
const newMembers = [additions.skills, additions.rules, additions.knowledge, additions.subagents];
const membersA = [shared, exclusive, identity("rules", 10)];
const membersB = [shared, otherExclusive, identity("knowledge", 12)];
const packMembers: Record<string, readonly Identity[]> = {
  [packA.fqn]: membersA,
  [packB.fqn]: membersB,
  [additions.packs.fqn]: [],
  [newPack.fqn]: newMembers,
  [mostlyPresent.fqn]: [shared, exclusive, otherExclusive, additions.skills],
};
const changedByRelease: Record<MixedRelease, readonly string[]> = {
  current: [],
  packs: [packA.fqn],
  mcps: [actionTargets.mcps.fqn],
  subagents: [actionTargets.subagents.fqn],
  rules: [actionTargets.rules.fqn],
  hooks: [actionTargets.hooks.fqn],
  knowledge: [actionTargets.knowledge.fqn],
  one: [actionTargets.skills.fqn],
  several: [
    actionTargets.skills.fqn,
    actionTargets.subagents.fqn,
    actionTargets.rules.fqn,
    actionTargets.knowledge.fqn,
  ],
  membership: [packA.fqn],
};

// Real public AXM prose provides different-sized, normally compressible payloads.
// Fixture identity, version, manifests and native commands remain synthetic.
const readGuide = (name: string) =>
  fs.readFileSync(
    new URL("../knowledge/agent-extension-engineering/src/" + name, import.meta.url),
    "utf8",
  );
const publicBodies = {
  skills: readGuide("guides/workspace-management.md"),
  subagents: readGuide("guides/authoring-agent-definitions.md"),
  rules: readGuide("principles/preserve-agent-judgment.md"),
  knowledge: readGuide("glossary.md"),
};
const body = (subject: Identity, version: string, content: string) =>
  "Fixture " + subject.fqn + " release " + version + ".\n\n" + content;

const publish = (registry: FileRegistry, subject: Identity, versions: readonly string[]) => {
  const { kind, name } = subject;
  switch (kind) {
    case "skills":
      return registry.writeSkill(
        name,
        versions.map((version) => ({ version, body: body(subject, version, publicBodies.skills) })),
      );
    case "subagents":
      return registry.writeSubagent(
        name,
        versions.map((version) => ({
          version,
          body: body(subject, version, publicBodies.subagents),
        })),
      );
    case "rules":
      return registry.writeRule(
        name,
        versions.map((version) => ({ version, body: body(subject, version, publicBodies.rules) })),
      );
    case "knowledge":
      return registry.writeKnowledge(
        name,
        versions.map((version) => ({
          version,
          body: body(subject, version, publicBodies.knowledge),
        })),
      );
    case "mcps":
      return registry.writeMcp(
        name,
        versions.map((version) => ({ version })),
      );
    case "hooks":
      return registry.writeHook(
        name,
        versions.map((version) => ({ version })),
      );
    case "packs":
      return registry.writePack(
        name,
        versions.map((version) => {
          const members =
            subject.fqn === packA.fqn && version === advanced
              ? membersA.map((member) => (member.fqn === exclusive.fqn ? added : member))
              : packMembers[subject.fqn];
          if (!members) throw new Error("Unknown benchmark Pack: " + subject.fqn);
          return {
            version,
            dependencies: Object.fromEntries(members.map((member) => [member.fqn, "^1.0.0"])),
          };
        }),
      );
  }
};

const mcpDeclaration = ({ fqn, name }: Identity) => ({
  source: "test:" + fqn,
  distribution: {
    kind: "package",
    registryType: "npm",
    registryBaseUrl: "https://registry.npmjs.org",
    identifier: owner + "/" + name,
    runtimeHint: "npx",
    transport: "stdio",
  },
  bindings: [],
});

export const startMixedWorkspaceFixture = Effect.fnUntraced(function* (
  root: string,
  size: 25 | 50,
  archiveBodyDelayMs: number,
) {
  const { source, installed, direct, packages, memberIdentities, catalog, transitive } =
    yield* Effect.try({
      try: () => {
        const source = makeFileRegistry({ root: path.join(root, "registry-" + String(size)) });
        const installed = Array.from({ length: size - 2 }, (_, index) => {
          const kind = leafKinds[index % leafKinds.length];
          if (kind === undefined) throw new Error("No fixture kind at index " + String(index));
          return identity(kind, index + 1);
        }).concat(packA, packB);
        const transitive = [...new Set([...membersA, ...membersB].map((member) => member.fqn))];
        const direct = installed.filter((item) => !transitive.includes(item.fqn));
        const catalog = [...installed, ...Object.values(additions), newPack, mostlyPresent, added];
        for (const entry of catalog) publish(source, entry, [accepted]);
        const packages = catalog.map(({ fqn }) => {
          const archive = fs.readFileSync(
            path.join(source.root, "extensions", fqn, accepted + ".zip"),
          );
          return {
            fqn,
            archiveBytes: archive.byteLength,
            sha256: createHash("sha256").update(archive).digest("hex"),
          };
        });
        const memberIdentities = Object.fromEntries(
          Object.entries(packMembers).map(([fqn, entries]) => [
            fqn,
            entries.map((item) => item.fqn),
          ]),
        );
        return { source, installed, direct, packages, memberIdentities, catalog, transitive };
      },
      catch: (cause) => fixtureFailure(String(cause)),
    });
  const registry = yield* startLifecycleRegistry(source.root, archiveBodyDelayMs);
  let previous: MixedRelease = "current";
  return {
    registry,
    manifest: {
      size,
      agents: ["claude-code"],
      source: "loopback HTTP Registry",
      archiveBodyDelayMs,
      declarationCount: direct.length,
      uniqueResolvedCount: installed.length,
      uniquePackMemberCount: transitive.length,
      packMembers: memberIdentities,
      direct: direct.map((item) => item.fqn),
      installed: installed.map((item) => item.fqn),
      packages,
      accepted,
      advanced,
      packMetadataVersion: metadataVersion,
    },
    releaseVersion,
    writeSettings(workspace: string, origin = registry.url) {
      fs.mkdirSync(workspace, { recursive: true });
      const groups = Object.fromEntries(
        [...leafKinds, "packs"].map((kind) => [
          kind === "mcps" ? "mcpServers" : kind,
          Object.fromEntries(
            direct
              .filter((entry) => entry.kind === kind)
              .map((entry) => [entry.name, kind === "mcps" ? mcpDeclaration(entry) : entry.fqn]),
          ),
        ]),
      );
      fs.writeFileSync(
        path.join(workspace, "axm.json"),
        JSON.stringify(
          {
            owner,
            agents: ["claude-code"],
            instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: false },
            defaultRegistry: "test",
            minimumReleaseAge: "0s",
            sources: [{ name: "test", type: "registry", location: origin }],
            ...groups,
          },
          null,
          2,
        ) + "\n",
      );
    },
    selectRelease(next: MixedRelease) {
      for (const item of catalog) {
        const priorVersion = changedByRelease[previous].includes(item.fqn)
          ? releaseVersion(previous)
          : accepted;
        const version = changedByRelease[next].includes(item.fqn) ? releaseVersion(next) : accepted;
        if (priorVersion !== version)
          publish(source, item, version === accepted ? [accepted] : [accepted, version]);
      }
      previous = next;
    },
    direct: direct.map((item) => item.fqn),
    members: transitive,
    sharedMember: shared.fqn,
    pack: packA.fqn,
    otherPack: packB.fqn,
    removedMember: exclusive.fqn,
    addedMember: added.fqn,
    changedByRelease,
    packMembers: memberIdentities,
    actionTarget: EffectRecord.map(actionTargets, (item) => item.fqn),
    installTargets: {
      ...EffectRecord.map(additions, (item) => item.fqn),
      packNew: newPack.fqn,
      packMostlyPresent: mostlyPresent.fqn,
    },
  };
});
