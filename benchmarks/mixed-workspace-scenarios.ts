import type * as Effect from "effect/Effect";
import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { getStaticTOMLValue, parseTOML } from "toml-eslint-parser";
import * as Schema from "effect/Schema";
import { mixedNativeProjections } from "./mixed-workspace-native.js";
import type { MixedRelease, startMixedWorkspaceFixture } from "./mixed-workspace-fixture.js";

export type MixedFixture = Effect.Success<ReturnType<typeof startMixedWorkspaceFixture>>;
const kinds = ["skills", "mcps", "subagents", "rules", "hooks", "knowledge", "packs"] as const;
const discoveryId = (kind: (typeof kinds)[number]) =>
  kind === "skills" ? "update/discover-one" : "update/discover-one-" + kind;
export const singleChangeDiscoveryIds = kinds.map(discoveryId);
const approve = "--accept-execution-changes";
export interface Scenario {
  readonly id: string;
  readonly args: readonly string[];
  readonly subject?: string;
  readonly release?: MixedRelease;
  readonly start?: "disabled" | "missing-projection" | "warm-restore" | "cold-restore";
  readonly paired?: boolean;
}

export const workspaceUpdates = {
  current: { id: "update/current", args: ["update", approve], paired: true },
  preview: { id: "update/preview", args: ["update", "--preview"] },
  membership: {
    id: "update/workspace-membership",
    args: ["update", approve],
    release: "membership",
    paired: true,
  },
} satisfies Record<string, Scenario>;

export function scenarios(f: MixedFixture): readonly Scenario[] {
  const result: Scenario[] = [
    { id: "startup", args: ["--version"], paired: true },
    { id: "list", args: ["list"], paired: true },
    ...Object.values(workspaceUpdates),
    {
      id: "update/targeted",
      args: ["update", f.actionTarget.skills, approve],
      release: "one",
      paired: true,
    },
    { id: discoveryId("skills"), args: ["update", approve], release: "one", paired: true },
    { id: "update/several", args: ["update", approve], release: "several", paired: true },
    {
      id: "update/membership",
      args: ["update", f.pack, approve],
      release: "membership",
      paired: true,
    },
    { id: "sync/preview", args: ["sync", "--preview"], paired: true },
    { id: "sync/settled", args: ["sync", approve], paired: true },
    { id: "sync/repair", args: ["sync", approve], start: "missing-projection", paired: true },
    { id: "sync/restore-warm", args: ["sync", approve], start: "warm-restore", paired: true },
    { id: "sync/restore-cold", args: ["sync", approve], start: "cold-restore", paired: true },
  ];
  for (const kind of kinds) {
    const subject = f.actionTarget[kind];
    const paired = kind === "skills" || kind === "packs";
    if (kind !== "skills") {
      result.push(
        {
          id: "update/targeted-" + kind,
          subject,
          release: kind,
          args: ["update", subject, approve],
          paired: kind === "packs",
        },
        {
          id: discoveryId(kind),
          subject,
          release: kind,
          args: ["update", approve],
          paired: kind === "packs",
        },
      );
    }
    result.push({
      id: "show/" + kind,
      subject,
      args: ["show", subject],
      paired: kind === "skills",
    });
    result.push({
      id: "install/" + kind,
      subject: f.installTargets[kind],
      args: ["install", f.installTargets[kind], approve],
      paired,
    });
    result.push({ id: "uninstall/" + kind, subject, args: ["uninstall", subject], paired });
    result.push({ id: "disable/" + kind, subject, args: ["disable", subject], paired });
    result.push({
      id: "enable/" + kind,
      subject,
      start: "disabled",
      args: ["enable", subject, approve],
      paired,
    });
  }
  for (const [id, subject] of [
    ["install/pack-new", f.installTargets.packNew],
    ["install/pack-mostly-present", f.installTargets.packMostlyPresent],
  ] as const) {
    result.push({ id, subject, args: ["install", subject, approve], paired: true });
  }
  return result;
}

const document = Schema.Record(Schema.String, Schema.Unknown);
const object = Schema.decodeUnknownSync(document);
const hash = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export function workspaceState(
  f: MixedFixture,
  workspace: string,
  capture: "initial" | "outcome" = "initial",
) {
  const inspectPayloads = capture === "outcome";
  const raw = fs.readFileSync(path.join(workspace, "axm.lock"), "utf8");
  const settingsText = fs.readFileSync(path.join(workspace, "axm.json"), "utf8");
  const lock = getStaticTOMLValue(parseTOML(raw));
  const rows = Schema.decodeUnknownSync(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        version: Schema.String,
        archive: Schema.String,
        tree: Schema.String,
      }),
    ),
  )(lock["package"]);
  const canonical = new Map<string, string>();
  const packages = Object.fromEntries(
    rows.map(({ id, version, archive, tree }) => {
      const index = id.indexOf("/@acme/");
      if (index < 0) throw new Error("Unexpected package ID " + id);
      const fqn = id.slice(index + 1);
      const directory = path.join(workspace, "agent_extensions", id);
      canonical.set(fqn, directory);
      const materialized = fs.existsSync(directory);
      let dependencies: Record<string, string> | undefined;
      if (materialized) {
        const manifests = fs
          .readdirSync(directory)
          .filter((n) => /^(?:skill|mcp|subagent|rule|hook|knowledge|pack)\.json$/.test(n));
        const file = manifests[0];
        if (manifests.length !== 1 || !file)
          throw new Error("Expected one package manifest: " + fqn);
        const manifest = Schema.decodeUnknownSync(
          Schema.fromJsonString(
            Schema.Struct({
              owner: Schema.String,
              name: Schema.String,
              version: Schema.String,
              dependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
            }),
          ),
        )(fs.readFileSync(path.join(directory, file), "utf8"));
        if (
          manifest.owner !== "@acme" ||
          manifest.name !== path.posix.basename(fqn) ||
          manifest.version !== version
        )
          throw new Error("Installed manifest disagrees with the lock: " + fqn);
        if (file === "pack.json") dependencies = manifest.dependencies;
      }
      return [
        fqn,
        {
          version,
          archive,
          tree,
          materialized,
          ...(dependencies ? { dependencies } : {}),
        },
      ];
    }),
  );
  const settings = Schema.decodeUnknownSync(Schema.fromJsonString(document))(settingsText);
  const direct = Object.fromEntries(
    kinds.flatMap((kind) =>
      Object.entries(object(settings[kind === "mcps" ? "mcpServers" : kind] ?? {})).map(
        ([name, value]) => [
          "@acme/" + kind + "/" + name,
          typeof value === "string" || object(value)["enabled"] !== false,
        ],
      ),
    ),
  );
  return {
    packages,
    direct,
    ...mixedNativeProjections(workspace, f.manifest.packages, packages, canonical, inspectPayloads),
    capture,
    settingsHash: hash(settingsText),
    lockHash: hash(raw),
  };
}

type State = ReturnType<typeof workspaceState>;
function difference(a: readonly string[], b: readonly string[]) {
  return [...new Set(a.filter((s) => !b.includes(s)))].sort();
}
function equals(actual: readonly string[], expected: readonly string[], label: string) {
  const unexpected = difference(actual, expected),
    missing = difference(expected, actual);
  if (missing.length || unexpected.length)
    throw new Error(
      label + ": missing " + missing.join(",") + " unexpected " + unexpected.join(","),
    );
}
const outputSchema = Schema.Struct({
  ok: Schema.Boolean,
  outcome: Schema.String,
  result: document,
});
export function verifyOutcome(
  f: MixedFixture,
  scenario: Scenario,
  before: State,
  after: State,
  stdout: string,
) {
  const { id, subject } = scenario;
  if (after.capture !== "outcome")
    throw new Error(
      "Postconditions require inspecting the agent-visible payloads after the process exits",
    );
  const wire =
    id === "startup"
      ? undefined
      : Schema.decodeUnknownSync(Schema.fromJsonString(outputSchema))(stdout);
  if (wire && !wire.ok) throw new Error(id + " reported failure");
  const counts = wire?.result["counts"];
  if (counts) {
    const values = object(counts);
    for (const key of ["blocked", "cancelled", "failed", "interrupted", "rolledBack", "warnings"])
      if (typeof values[key] === "number" && values[key] !== 0)
        throw new Error(id + " reported " + key);
  }
  if (!wire && !/\d+\.\d+\.\d+/.test(stdout)) throw new Error("Missing version");
  const operation = id.split("/")[0];
  const additions: string[] = [],
    removals: string[] = [];
  const packOnly = difference(f.packMembers[f.pack] ?? [], f.packMembers[f.otherPack] ?? []);
  if (subject && operation === "install")
    additions.push(
      subject,
      ...difference(f.packMembers[subject] ?? [], Object.keys(before.packages)),
    );
  if (subject && operation === "uninstall") removals.push(subject);
  if (subject === f.pack && (operation === "uninstall" || operation === "disable"))
    removals.push(...packOnly);
  if (scenario.release === "membership") {
    additions.push(f.addedMember);
    removals.push(f.removedMember);
  }
  const expectedIds = [...difference(f.manifest.installed, removals), ...additions];
  equals(Object.keys(after.packages), expectedIds, id + " final lock");
  const expectedDirect = difference(
    f.direct,
    operation === "uninstall" && subject ? [subject] : [],
  );
  if (operation === "install" && subject) expectedDirect.push(subject);
  equals(Object.keys(after.direct), expectedDirect, id + " direct declarations");
  const expectedChanges = scenario.release ? f.changedByRelease[scenario.release] : [];
  const changedPackages = Object.entries(after.packages)
    .filter(([fqn, p]) => before.packages[fqn] && before.packages[fqn]?.version !== p.version)
    .map(([fqn, { version, archive, tree }]) => ({ fqn, version, archive, tree }))
    .sort((a, b) => a.fqn.localeCompare(b.fqn));
  const changedVersions = changedPackages.map(({ fqn }) => fqn);
  equals(changedVersions, expectedChanges, id + " accepted version changes");
  for (const [fqn, p] of Object.entries(after.packages)) {
    const version =
      scenario.release && expectedChanges.includes(fqn)
        ? f.releaseVersion(scenario.release)
        : f.manifest.accepted;
    if (!p.materialized || p.version !== version)
      throw new Error(id + " wrong materialization or version for " + fqn);
    const prior = before.packages[fqn];
    if (
      prior &&
      changedVersions.includes(fqn) &&
      (prior.archive === p.archive || prior.tree === p.tree)
    )
      throw new Error(
        id + " changed the version without publishing the expected new package bytes " + fqn,
      );
    if (
      prior &&
      !changedVersions.includes(fqn) &&
      (prior.archive !== p.archive || prior.tree !== p.tree)
    )
      throw new Error(id + " changed unrelated content " + fqn);
  }
  if (operation === "update" && scenario.release && scenario.release !== "membership") {
    for (const pack of [f.pack, f.otherPack]) {
      const prior = before.packages[pack]?.dependencies,
        next = after.packages[pack]?.dependencies;
      if (!prior || !next) throw new Error(id + " missing installed Pack dependencies: " + pack);
      equals(
        Object.keys(next),
        f.packMembers[pack] ?? [],
        id + " retained Pack membership " + pack,
      );
      if (Object.keys(next).some((member) => next[member] !== prior[member]))
        throw new Error(id + " changed member range " + pack);
    }
  }
  for (const [fqn, enabled] of Object.entries(after.direct)) {
    if (enabled !== !(operation === "disable" && fqn === subject))
      throw new Error(id + " wrong activation in settings for " + fqn);
  }
  // Pack-only members, direct packages, and untouched neighbors must all retain
  // their own expected outputs after each operation, including a complete restore.
  equals(after.partialProjections, [], id + " incomplete or stale native projections");
  const expectedActive = expectedIds.filter(
    (fqn) => !fqn.includes("/packs/") && !(operation === "disable" && fqn === subject),
  );
  equals(
    Object.keys(after.nativeActive).filter((fqn) => after.nativeActive[fqn]),
    expectedActive,
    id + " native projections",
  );
  if (id === "sync/repair" || id === "sync/preview" || id === "sync/settled") {
    const damaged = id === "sync/repair" ? [f.actionTarget.skills] : [];
    equals(before.partialProjections, damaged, id + " starting partial projections");
    equals(
      Object.keys(before.nativeActive).filter((fqn) => before.nativeActive[fqn]),
      difference(expectedActive, damaged),
      id + " starting native projections",
    );
  }
  if (scenario.start === "warm-restore" || scenario.start === "cold-restore") {
    if (
      Object.values(before.packages).some((pkg) => pkg.materialized) ||
      Object.values(before.nativeActive).some(Boolean) ||
      before.partialProjections.length ||
      before.danglingSkillLinks.length
    )
      throw new Error(id + " requires an unmaterialized starting workspace");
  }
  if (id === "sync/preview" || id === "sync/settled") {
    const counts = object(wire?.result["counts"]);
    if (wire?.outcome !== "no-op" || counts["planned"] !== 0 || counts["committed"] !== 0)
      throw new Error(id + " expected a settled no-op with no planned or committed units");
  }
  if (id === "update/preview" && wire?.outcome !== "previewed")
    throw new Error("Expected an update preview");
  if (id === "update/current" && wire?.outcome !== "no-op")
    throw new Error("Expected an already-current update");
  if (
    id === "startup" ||
    id === "list" ||
    operation === "show" ||
    id === "sync/preview" ||
    id === "sync/settled" ||
    id === "update/preview" ||
    id === "update/current"
  ) {
    if (before.settingsHash !== after.settingsHash || before.lockHash !== after.lockHash)
      throw new Error(id + " modified accepted inputs");
  }
  if (id === "list") {
    const items = Schema.decodeUnknownSync(
      Schema.Array(Schema.Struct({ fqn: Schema.optionalKey(Schema.String) })),
    )(wire?.result["items"]);
    equals(
      items.flatMap((i) => (i.fqn ? [i.fqn] : [])),
      f.manifest.installed,
      id + " reported membership",
    );
  }
  if (operation === "show" && subject) {
    const shown = Schema.decodeUnknownSync(
      Schema.Array(
        Schema.Struct({
          id: Schema.String,
          identity: Schema.Struct({ fqn: Schema.String }),
        }),
      ),
    )(wire?.result["items"]);
    const requests = Schema.decodeUnknownSync(
      Schema.Array(
        Schema.Struct({
          input: Schema.String,
          resolution: Schema.String,
          subjectRefs: Schema.Array(Schema.String),
        }),
      ),
    )(wire?.result["requests"]);
    if (
      !shown.some(
        (item) =>
          item.identity.fqn === subject &&
          requests.some(
            (request) =>
              request.input === subject &&
              request.resolution === "resolved" &&
              request.subjectRefs.includes(item.id),
          ),
      )
    )
      throw new Error(id + " did not return the requested item");
  }
  const newPackages = difference(Object.keys(after.packages), Object.keys(before.packages));
  const removedPackages = difference(Object.keys(before.packages), Object.keys(after.packages));
  const restored = Object.entries(after.packages).filter(
    ([k, p]) => p.materialized && before.packages[k]?.materialized === false,
  ).length;
  return {
    outcome: wire?.outcome ?? "version",
    packageCount: expectedIds.length,
    added: newPackages,
    removed: removedPackages,
    advanced: changedVersions,
    changedPackages,
    restored,
    danglingSkillLinks: after.danglingSkillLinks,
    projectionChanges: Object.keys(after.nativeActive)
      .filter((k) => after.nativeActive[k] !== before.nativeActive[k])
      .sort(),
  };
}

/** The quality gate rejects any dangling native Skill, including a stale, exclusively owned member. */
export function requireCleanProjections(links: readonly string[]) {
  if (links.length) throw new Error("Dangling projections: " + links.join(", "));
}
