import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { InstallSelectionInteraction } from "@agentxm/workspace-kernel/operations";
import { SourceHostProviders } from "@agentxm/workspace-kernel/sources";
import { installRequest, makeInstallWorld } from "../../testing/install-world.js";
import { InstallExtensions } from "./install-extensions.js";

it.effect.each(["glob", "picker"] as const)(
  "a Registry %s decides release eligibility only for chosen names",
  (choice) => {
    const world = makeInstallWorld();
    world.registry.writeSkill("review", [{ version: "1.0.0", body: "Chosen." }]);
    world.registry.writeSkill("draft", [{ version: "1.0.0", body: "Unselected." }]);
    const events: Array<string> = [];
    return world.workspace
      .provide(
        Effect.gen(function* () {
          const providers = yield* SourceHostProviders;
          const before = world.workspace.snapshot();
          yield* InstallExtensions.prepare(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: "@acme/skills" },
              names: choice === "glob" ? ["rev*"] : [],
              all: false,
              nonInteractive: choice === "glob",
            }),
          ).pipe(
            Effect.provideService(InstallSelectionInteraction, {
              select: (available) => {
                events.push(
                  available
                    .map(({ name }) => name)
                    .sort()
                    .join(","),
                );
                return Effect.succeed(available.filter(({ name }) => name === "review"));
              },
            }),
            Effect.provideService(SourceHostProviders, {
              ...providers,
              resolveNamedRegistry: (source, options) => {
                events.push(options.name);
                return providers.resolveNamedRegistry(source, options);
              },
            }),
          );
          expect(events).toEqual(choice === "glob" ? ["review"] : ["draft,review", "review"]);
          expect(world.workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
  },
);
