// Raw filesystem edits put an installed workspace into each drifted state and
// restore it exactly afterwards, so every state is judged in one workspace.
import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import type { FileRegistry } from "@agentxm/registry-client/testing";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import {
  observeSettledInstalls,
  settledInstallFor,
} from "@agentxm/workspace-kernel/reconciliation";
import { observeSatisfiedInstall } from "@agentxm/workspace-kernel/reconciliation/testing";
import { acceptedLockedResolutionRef } from "@agentxm/workspace-kernel/workspace-state";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../testing/install-world.js";
import { makeGitSkillRepository, type GitSkillRepository } from "../../testing/git-repositories.js";

export const specification = defineSpecification({
  requirement: "workspace/reconciliation/settled-installs-agree-with-install-preflight",
  title: "Observing many installs at once settles exactly what each install would find satisfied",
  statement:
    "When AXM observes in one observation which accepted extensions are already settled, it shall report an extension settled for a resolved ref and declaration exactly when the preflight of an install of that ref with that declaration would find the install satisfied and every other extension supplied by the same retained package is settled as well.",
  class: "functional",
  role: "supporting",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundary: "platform",
  boundaryRationale:
    "Production acquisition, canonical observation and every native observer read one installed temporary workspace with a file Registry and a local Git server; drift is made on disk between observations.",
  methods: ["decision-table"],
  derivedFrom: [
    "cli/install/reinstall-is-idempotent",
    "cli/update/advances-resolution-within-intent",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
  limitations: [
    {
      limitation:
        "HTTP sources and retained packages that supply several extensions are not in the table; the table does not show a package held back by one drifted component.",
      retirementCondition:
        "A settled multi-extension retained package is planned by update, and the table gains its states.",
    },
  ],
});

const TYPES = ["skill", "subagent", "rule", "hook", "knowledge"] as const;
type EntryType = (typeof TYPES)[number] | "pack";

/** An installed extension: `subject` entries are drifted by a state, the others are not. */
interface Entry {
  readonly type: EntryType;
  readonly name: string;
  readonly subject: boolean;
  /** The accepted resolution an update would resolve again. */
  readonly accepted: ExtensionRef;
  /** The native location a configured agent reads it from; a Pack has none. */
  readonly native: string | undefined;
  /** The usable canonical package. */
  readonly canonical: string;
}

const publish = (registry: FileRegistry, type: (typeof TYPES)[number], name: string) => {
  const versions = [{ version: "1.0.0", body: "Accepted guidance." }];
  switch (type) {
    case "skill":
      return registry.writeSkill(name, versions);
    case "subagent":
      return registry.writeSubagent(name, versions);
    case "rule":
      return registry.writeRule(name, versions);
    case "hook":
      return registry.writeHook(name, versions);
    case "knowledge":
      return registry.writeKnowledge(name, versions);
  }
};

type Restore = () => void;

/** The installed workspace a state drifts, and where it moves entries aside. */
interface Drift {
  readonly root: string;
  /** Move an entry out of the workspace; restoring renames the same entry back. */
  readonly moveAside: (target: string) => Restore;
}

const driftIn = (root: string, aside: string): Drift => {
  let moved = 0;
  return {
    root,
    moveAside: (target) => {
      const away = nodePath.join(aside, String(moved++));
      fs.renameSync(target, away);
      return () => {
        fs.rmSync(target, { recursive: true, force: true });
        fs.renameSync(away, target);
      };
    },
  };
};

/** Rewrite a file in place, or re-point a symbolic link; restoring writes the prior value back. */
const rewrite = (target: string, edit: (text: string) => string): Restore => {
  if (fs.lstatSync(target).isSymbolicLink()) {
    const prior = fs.readlinkSync(target);
    fs.unlinkSync(target);
    fs.symlinkSync(edit(prior), target);
    return () => {
      fs.unlinkSync(target);
      fs.symlinkSync(prior, target);
    };
  }
  const prior = fs.readFileSync(target);
  fs.writeFileSync(target, edit(prior.toString("utf8")));
  return () => fs.writeFileSync(target, prior);
};

/** Put an entry AXM did not write where the native location was. */
const replaceWithForeign = (drift: Drift, target: string): Restore => {
  const linkOrDirectory =
    fs.lstatSync(target).isSymbolicLink() || fs.lstatSync(target).isDirectory();
  const restore = drift.moveAside(target);
  if (linkOrDirectory) {
    fs.mkdirSync(target);
    fs.writeFileSync(nodePath.join(target, "SKILL.md"), "Foreign guidance.\n");
  } else {
    fs.writeFileSync(
      target,
      target.endsWith(".json") ? `${JSON.stringify({ foreign: true })}\n` : "Foreign content.\n",
    );
  }
  return restore;
};

const firstFile = (directory: string): string => {
  for (const entry of fs
    .readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))) {
    const child = nodePath.join(directory, entry.name);
    if (entry.isFile()) return child;
    if (entry.isDirectory()) return firstFile(child);
  }
  throw new Error(`No file under ${directory}`);
};

/** The native locations of `entries`, each once. */
const natives = (entries: ReadonlyArray<Entry>) => [
  ...new Set(entries.flatMap((entry) => (entry.native === undefined ? [] : [entry.native]))),
];

const disable = (root: string, entry: Entry): Restore =>
  rewrite(nodePath.join(root, "axm.json"), (text) => {
    const settings: unknown = JSON.parse(text);
    const plural = toExtensionTypePlural(entry.type);
    if (typeof settings !== "object" || settings === null) throw new Error("Expected settings");
    const entries: unknown = Reflect.get(settings, plural);
    if (typeof entries !== "object" || entries === null) throw new Error(`Expected ${plural}`);
    const configured: unknown = Reflect.get(entries, entry.name);
    const disabled =
      typeof configured === "string"
        ? { source: configured, enabled: false }
        : typeof configured === "object" && configured !== null
          ? { ...configured, enabled: false }
          : undefined;
    if (disabled === undefined) throw new Error(`Expected ${entry.type} ${entry.name}`);
    return `${JSON.stringify({ ...settings, [plural]: { ...entries, [entry.name]: disabled } }, null, 2)}\n`;
  });

/** What an update would ask for an entry, and what the state makes of the subjects. */
interface State {
  readonly state: string;
  readonly drift: (drift: Drift, subjects: ReadonlyArray<Entry>) => ReadonlyArray<Restore>;
  readonly ref?: (accepted: ExtensionRef) => ExtensionRef;
  readonly versionRange?: Option.Option<string>;
  /**
   * Whether a subject of this type is settled in the state; absent where that
   * is each native observer's own judgment and only agreement is asserted.
   */
  readonly settles?: (type: EntryType) => boolean;
}

const unchanged = () => [];
const instructionTypes: ReadonlySet<EntryType> = new Set(["rule", "knowledge"]);

const STATES: ReadonlyArray<State> = [
  { state: "current", drift: unchanged, settles: () => true },
  {
    state: "canonical edited",
    drift: (_root, subjects) =>
      subjects.map((entry) =>
        rewrite(firstFile(entry.canonical), (text) => `${text}\nEdited guidance.\n`),
      ),
    settles: () => false,
  },
  {
    state: "canonical missing",
    drift: (drift, subjects) => subjects.map((entry) => drift.moveAside(entry.canonical)),
    settles: () => false,
  },
  {
    state: "native output removed",
    drift: (drift, subjects) => natives(subjects).map((native) => drift.moveAside(native)),
    // A Pack projects nothing itself; its member here is not drifted.
    settles: (type) => type === "pack",
  },
  {
    state: "native output edited",
    drift: (_root, subjects) =>
      natives(subjects).map((native) =>
        rewrite(native, (text) =>
          subjects.reduce((edited, entry) => edited.replaceAll(entry.name, "edited"), text),
        ),
      ),
  },
  {
    state: "foreign-owned native output",
    drift: (drift, subjects) =>
      natives(subjects).map((native) => replaceWithForeign(drift, native)),
  },
  {
    state: "disabled",
    drift: (drift, subjects) => subjects.map((entry) => disable(drift.root, entry)),
    settles: () => false,
  },
  {
    state: "declared range changed",
    drift: unchanged,
    versionRange: Option.some("^1.0.0"),
    settles: () => false,
  },
  {
    state: "version advanced",
    drift: unchanged,
    ref: (accepted) =>
      accepted.refType === "registry"
        ? { ...accepted, version: decodeVersionSync("1.1.0") }
        : accepted.refType === "git-hosted"
          ? { ...accepted, gitCommitSha: "f".repeat(40) }
          : accepted,
    settles: () => false,
  },
  {
    state: "missing instruction alias",
    drift: (drift) => [drift.moveAside(nodePath.join(drift.root, "CLAUDE.md"))],
    settles: (type) => !instructionTypes.has(type),
  },
  { state: "current once every drift is restored", drift: unchanged, settles: () => true },
];

/** One installed workspace every state drifts and restores. */
class InstalledWorkspace extends Context.Service<
  InstalledWorkspace,
  {
    readonly world: InstallWorld;
    readonly drift: Drift;
    readonly entries: ReadonlyArray<Entry>;
  }
>()(
  "@agentxm/workspace-features/lifecycle/update/settled-installs-agree-with-install-preflight.spec/InstalledWorkspace",
) {}

const install = (world: InstallWorld, repository: GitSkillRepository) =>
  Effect.gen(function* () {
    const declared: Array<Pick<Entry, "type" | "name" | "subject">> = [];
    for (const type of TYPES)
      for (const [name, subject] of [
        ["steady", false],
        ["subject", true],
      ] as const) {
        publish(world.registry, type, name);
        yield* applyInstallAcceptingExecutionChanges(
          installRequest({
            type,
            subject: { kind: "source", source: `@acme/${toExtensionTypePlural(type)}/${name}` },
          }),
        );
        declared.push({ type, name, subject });
      }
    yield* applyInstallAcceptingExecutionChanges(
      installRequest({
        type: "skill",
        subject: { kind: "source", source: repository.url },
        names: ["vendored"],
      }),
    );
    declared.push({ type: "skill", name: "vendored", subject: true });
    world.registry.writeSkill("bundled", [{ version: "1.0.0", body: "Accepted guidance." }]);
    world.registry.writePack("bundle", [
      { version: "1.0.0", dependencies: { "@acme/skills/bundled": "^1.0.0" } },
    ]);
    yield* applyInstallAcceptingExecutionChanges(
      installRequest({ type: "pack", subject: { kind: "source", source: "@acme/packs/bundle" } }),
    );
    declared.push({ type: "pack", name: "bundle", subject: true });
    const settled = yield* observeSettledInstalls({ type: Option.none() });
    const entries = yield* Effect.forEach(declared, (entry) =>
      Effect.gen(function* () {
        const accepted = yield* acceptedLockedResolutionRef(entry);
        const observed = settled.get(`${entry.type}:${entry.name}`);
        const native = observed?.observation.nativeLocations.find((location) =>
          location.configuredConsumers.includes("claude-code"),
        );
        if (
          Option.isNone(accepted) ||
          observed === undefined ||
          (native === undefined && entry.type !== "pack")
        )
          return yield* Effect.die(
            new Error(`Expected ${entry.type} ${entry.name} to be installed and settled`),
          );
        return {
          ...entry,
          accepted: accepted.value,
          native: native?.address.path,
          canonical: nodePath.join(world.workspace.root, observed.canonicalPath),
        } satisfies Entry;
      }),
    );
    return entries;
  });

const InstalledWorkspaceLive = Layer.effect(
  InstalledWorkspace,
  Effect.gen(function* () {
    const aside = yield* Effect.acquireRelease(
      Effect.sync(() => fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-settled-aside-"))),
      (directory) => Effect.sync(() => fs.rmSync(directory, { recursive: true, force: true })),
    );
    const world = yield* Effect.acquireRelease(
      Effect.sync(() =>
        makeInstallWorld({
          settings: {
            agents: ["claude-code", "codex"],
            instructionFiles: { fileName: "AGENTS.md" },
          },
        }),
      ),
      (world) => Effect.sync(world.cleanup),
    );
    const repository = yield* Effect.acquireRelease(
      makeGitSkillRepository({ name: "vendored" }),
      (repository) => Effect.sync(repository.cleanup),
    );
    const entries = yield* world.workspace.provide(install(world, repository));
    return { world, drift: driftIn(world.workspace.root, aside), entries };
  }),
).pipe(Layer.provideMerge(NodeServices.layer));

/** Judge every entry by both predicates in the current workspace. */
const judge = (entries: ReadonlyArray<Entry>, state: State) =>
  Effect.gen(function* () {
    const settled = yield* observeSettledInstalls({ type: Option.none() });
    return yield* Effect.forEach(entries, (entry) =>
      Effect.gen(function* () {
        const asked = {
          ref:
            entry.subject && state.ref !== undefined ? state.ref(entry.accepted) : entry.accepted,
          declaration: {
            name: entry.name,
            versionRange:
              entry.subject && state.versionRange !== undefined
                ? state.versionRange
                : Option.none<string>(),
          },
        };
        return {
          entry: `${entry.type} ${entry.name}`,
          subject: entry.subject,
          type: entry.type,
          batch: Option.isSome(yield* settledInstallFor(settled, asked)),
          // A preflight that fails reports nothing satisfied.
          preflight: yield* observeSatisfiedInstall(asked).pipe(
            Effect.map(Option.isSome),
            Effect.orElseSucceed(() => false),
          ),
        };
      }),
    );
  });

layer(InstalledWorkspaceLive, { excludeTestServices: true, timeout: "2 minutes" })(
  "Settled installs agree with the install preflight",
  (it) => {
    it.effect.each(STATES)(
      "$state",
      (state) =>
        Effect.gen(function* () {
          const { world, drift, entries } = yield* InstalledWorkspace;
          const restores = state.drift(
            drift,
            entries.filter((entry) => entry.subject),
          );
          const judged = yield* world.workspace.provide(judge(entries, state)).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                for (const restore of [...restores].reverse()) restore();
              }),
            ),
          );
          expect(judged.map(({ entry, batch }) => [entry, batch])).toEqual(
            judged.map(({ entry, preflight }) => [entry, preflight]),
          );
          const settles = state.settles;
          if (settles === undefined) return;
          const subjects = judged.filter(({ subject }) => subject);
          expect(subjects.map(({ entry, preflight }) => [entry, preflight])).toEqual(
            subjects.map(({ entry, type }) => [entry, settles(type)]),
          );
        }),
      60_000,
    );
  },
);
