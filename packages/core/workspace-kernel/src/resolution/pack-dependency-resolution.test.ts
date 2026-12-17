import { SourceHashSchema } from "@agentxm/extension-model/unstable/sources/source-hash";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Option from "effect/Option";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { evaluateSourceAuthority } from "./source-authority.js";
import type { PackMemberConstraintMap } from "@agentxm/extension-model/unstable/extensions";
import type {
  LocalSkillRef,
  RegistrySkillRef,
} from "@agentxm/extension-model/unstable/extensions/refs/skill";
import type { SourceHostProvidersService } from "../sources/index.js";
import { exactVersion, extensionName, handle } from "../workspace-state/testing.js";
import { decodeVersionRangeSync } from "@agentxm/extension-model/unstable/version-constraints";
import type {
  LocalPackRef,
  RegistryPackRef,
} from "@agentxm/extension-model/unstable/extensions/refs/pack";
import {
  resolvePackDependenciesWithReleaseAge,
  type ReleaseAgeAwarePackDependencyResolution,
} from "./pack-dependency-resolution.js";

const localPackRefFromConstraints = (dependencies: PackMemberConstraintMap): LocalPackRef => {
  const name = extensionName("toolkit");
  return {
    type: "pack",
    refType: "local",
    owner: handle("@acme"),
    name,
    version: exactVersion("1.0.0"),
    source: { type: "local", path: "/workspace/catalog" },
    sourcePath: "packs/toolkit",
    location: "file:///workspace/catalog/packs/toolkit",
    sourceMembers: [localSkill()],
    pack: {
      name,
      dependencies,
    },
  };
};

const localSkill = (): LocalSkillRef => {
  const name = extensionName("review");
  return {
    type: "skill",
    refType: "local",
    owner: handle("@acme"),
    name,
    source: { type: "local", path: "/workspace/catalog" },
    sourcePath: "skills/review",
    location: "file:///workspace/catalog/skills/review",
    skill: { name, description: Option.none(), metadata: Option.none() },
  };
};

const registrySource = {
  type: "registry" as const,
  name: "agentxm",
  location: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
  owner: Option.none(),
};

const packRef = (dependencies: Readonly<Record<string, string>>): RegistryPackRef => ({
  type: "pack",
  refType: "registry",
  pack: {
    name: extensionName("toolkit"),
    dependencies: Object.fromEntries(
      Object.entries(dependencies).map(([fqn, constraint]) => [
        fqn,
        decodeVersionRangeSync(constraint),
      ]),
    ),
  },
  source: registrySource,
  owner: handle("@acme"),
  publisherBindingId: "hbnd_pack",
  name: extensionName("toolkit"),
  version: exactVersion("1.0.0"),
  integrity: Option.some("sha512-pack"),
  packages: [],
});

const workspaceSkill = (version: string): ExtensionRef => {
  const name = extensionName("review");
  return {
    type: "skill",
    refType: "workspace",
    source: {
      type: "workspace",
      owner: handle("@acme"),
      extensionType: "skill",
      name,
    },
    owner: handle("@acme"),
    name,
    version: exactVersion(version),
    scope: "project",
    location: "file:///workspace/agent_extensions/@acme/skills/review",
    sourceHash: SourceHashSchema.make(
      "45cb6f3a225784d5e31ec1e249efa69b3491d68b07720c4abf0a630fdf60cc19",
    ),
    skill: { name, description: Option.none(), metadata: Option.none() },
  };
};

const registrySkill = (
  owner = handle("@acme"),
  name = extensionName("release"),
): RegistrySkillRef => {
  return {
    type: "skill",
    refType: "registry",
    source: registrySource,
    owner,
    publisherBindingId: "hbnd_release",
    name,
    version: exactVersion("2.1.0"),
    integrity: Option.some("sha512-release"),
    packages: [],
    skill: { name, description: Option.none(), metadata: Option.none() },
  };
};

const providers = (overrides: {
  readonly find?: SourceHostProvidersService["find"];
  readonly resolveNamedRegistry?: SourceHostProvidersService["resolveNamedRegistry"];
}): SourceHostProvidersService => ({
  resolveNamedRegistry: overrides.resolveNamedRegistry ?? (() => Effect.die("not used")),
  find: overrides.find ?? (() => Effect.die("not used")),
  fetch: () => Effect.die("unused"),
  acquireForTransition: () => Effect.die("unused"),
  cloneUrl: () => Option.none(),
  origin: () => "registry",
});

const agedEvaluation = {
  minimumReleaseAge: Duration.hours(24),
  evaluatedAt: DateTime.makeUnsafe("2026-08-12T00:00:00Z"),
  mode: "enforce" as const,
};

/** The dependencies a selected resolution carries; a held one fails the test. */
const selectedDependencies = (resolution: ReleaseAgeAwarePackDependencyResolution) =>
  resolution.kind === "selected"
    ? Effect.succeed(resolution.dependencies)
    : Effect.die(`expected a selected resolution, got ${resolution.kind}`);

describe("Pack member resolution without Registry release dates", () => {
  it.effect("resolves an explicit Registry member outside the Pack's local repository", () =>
    Effect.gen(function* () {
      const registryMember = registrySkill(handle("@agentxm"), extensionName("axm"));
      const resolveNamedRegistry: SourceHostProvidersService["resolveNamedRegistry"] = (
        _source,
        options,
      ) =>
        Effect.succeed({
          kind: "selected",
          target: `${options.owner}/skills/${options.name}`,
          ref: registryMember,
        });
      const resolved = yield* resolvePackDependenciesWithReleaseAge(
        localPackRefFromConstraints({
          "@agentxm/skills/axm": {
            source: {
              type: "registry",
              url: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
            },
            versionRange: decodeVersionRangeSync("^2.0.0"),
          },
        }),
        providers({ resolveNamedRegistry }),
        agedEvaluation,
      ).pipe(Effect.flatMap(selectedDependencies));

      expect(resolved.dependencyRefs).toEqual([registryMember]);
    }),
  );

  it.effect(
    "resolves a mixed workspace and Registry pack without replacing workspace authority",
    () =>
      Effect.gen(function* () {
        const resolveNamedRegistry: SourceHostProvidersService["resolveNamedRegistry"] = (
          _source,
          options,
        ) =>
          Effect.succeed({
            kind: "selected",
            target: `${options.owner}/skills/${options.name}`,
            ref: registrySkill(),
          });
        const resolved = yield* resolvePackDependenciesWithReleaseAge(
          packRef({
            "@acme/skills/review": "^1.0.0",
            "@acme/skills/release": "^2.0.0",
          }),
          providers({ resolveNamedRegistry }),
          agedEvaluation,
          undefined,
          ({ type, name }) =>
            Effect.succeed(
              type === "skill" && name === "review"
                ? { kind: "selected", ref: workspaceSkill("1.4.0") }
                : { kind: "absent" },
            ),
        ).pipe(Effect.flatMap(selectedDependencies));

        expect(resolved.resolvedSkills["@acme/skills/review"]).toMatchObject({
          source: "workspace",
          version: "1.4.0",
        });
        expect(resolved.resolvedSkills["@acme/skills/release"]).toMatchObject({
          source: "registry",
        });
      }),
  );

  it.effect(
    "fails on an incompatible workspace-authoritative version without Registry fallback",
    () =>
      Effect.gen(function* () {
        // The default providers die on any Registry fallback.
        const error = yield* resolvePackDependenciesWithReleaseAge(
          packRef({ "@acme/skills/review": "^2.0.0" }),
          providers({}),
          agedEvaluation,
          undefined,
          () => Effect.succeed({ kind: "selected", ref: workspaceSkill("1.4.0") }),
        ).pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "PackConstraintShadowed" });
      }),
  );

  it.effect("propagates a workspace authority blocker without Registry fallback", () =>
    Effect.gen(function* () {
      // The default providers die on any Registry fallback.
      const error = yield* resolvePackDependenciesWithReleaseAge(
        packRef({ "@acme/skills/review": "^1.0.0" }),
        providers({}),
        agedEvaluation,
        undefined,
        () => {
          const decision = evaluateSourceAuthority({
            target: {
              type: "skill",
              name: "review",
              identity: "@acme/skills/review",
            },
            relationship: { kind: "member", root: "@acme/packs/toolkit" },
            requested: {
              authority: "registry",
              fqn: "@acme/skills/review",
              registry: { sourceName: undefined, endpoint: undefined },
            },
            configured: {
              identity: { authority: "workspace", fqn: "@acme/skills/review" },
              status: "corrupt",
            },
          });
          return decision.kind === "blocked"
            ? Effect.succeed(decision)
            : Effect.die("expected blocked workspace authority");
        },
      ).pipe(Effect.flip);

      expect(error).toMatchObject({ _tag: "SourceAuthorityBlocked" });
    }),
  );

  it.effect("reports an accepted dependency outside the Pack constraint as a mismatch", () =>
    Effect.gen(function* () {
      const error = yield* resolvePackDependenciesWithReleaseAge(
        packRef({ "@acme/skills/release": "^3.0.0" }),
        providers({}),
        agedEvaluation,
        undefined,
        undefined,
        () => Effect.succeed(Option.some({ ref: registrySkill(), versionRange: Option.none() })),
      ).pipe(Effect.flip);

      expect(error).toMatchObject({ _tag: "AcceptedPackMemberIncompatible" });
    }),
  );
});

describe("Pack member resolution under the minimum release age", () => {
  const evaluation = agedEvaluation;

  const namedProviders = (
    resolveNamedRegistry: SourceHostProvidersService["resolveNamedRegistry"],
  ): SourceHostProvidersService => ({
    resolveNamedRegistry,
    find: () => Effect.die("unused"),
    fetch: () => Effect.die("unused"),
    acquireForTransition: () => Effect.die("unused"),
    cloneUrl: () => Option.none(),
    origin: () => "registry",
  });

  it.effect("holds the complete graph when a member is held", () =>
    Effect.gen(function* () {
      const resolved = yield* resolvePackDependenciesWithReleaseAge(
        packRef({ "@acme/skills/release": "^2.0.0" }),
        namedProviders((_source, options) =>
          Effect.succeed({
            kind: "policy_held",
            target: `${options.owner}/skills/${options.name}`,
            requestedRange: "^2.0.0",
            candidate: {
              version: "2.1.0",
              publishedAt: "2026-08-11T12:00:00.000Z",
              eligibleAt: "2026-08-12T12:00:00.000Z",
              minimumReleaseAgeSeconds: 86_400,
            },
          }),
        ),
        evaluation,
      );

      expect(resolved.kind).toBe("policy_held");
    }),
  );

  it.effect(
    "bypasses Registry and release-age selection for an accepted immutable dependency",
    () =>
      Effect.gen(function* () {
        const resolved = yield* resolvePackDependenciesWithReleaseAge(
          packRef({ "@acme/skills/release": "^2.0.0" }),
          namedProviders(() => Effect.die("Registry selection must not run")),
          evaluation,
          undefined,
          undefined,
          () => Effect.succeed(Option.some({ ref: registrySkill(), versionRange: Option.none() })),
        );

        expect(resolved).toMatchObject({
          kind: "selected",
          dependencies: {
            resolvedSkills: {
              "@acme/skills/release": { source: "registry", version: "2.1.0" },
            },
          },
        });
      }),
  );
});
