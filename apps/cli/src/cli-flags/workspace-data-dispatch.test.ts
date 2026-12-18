import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "@effect/vitest";
import { vi } from "vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import { PublishExtensions } from "@agentxm/workspace-features/publishing";
import { UpdateExtensions } from "@agentxm/workspace-features/lifecycle";
import { runCommand } from "../app.js";
import { baseLayer } from "../runtime.js";
import { TelemetryClientTest } from "../telemetry/index.js";
import { makeApplicationHomeFixture } from "../test-support/application-home-fixture.js";
import { extensionTypePresentation } from "../root/extension-type-presentation.js";
import { installableExtensionTypes } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { makeTestScreen } from "../test-support/test-screen.js";

it.live.each(installableExtensionTypes)(
  "delivers publication filters and selected update to their ordinary feature owners for %s",
  (type) =>
    Effect.scoped(
      Effect.gen(function* () {
        const fixture = yield* Effect.acquireRelease(
          Effect.sync(makeApplicationHomeFixture),
          (state) => Effect.sync(state.cleanup),
        );
        const registry = makeFileRegistry({ root: path.join(fixture.root, "registry") });
        fs.writeFileSync(
          path.join(fixture.invoking, "axm.json"),
          JSON.stringify({
            owner: "@acme",
            agents: [],
            defaultRegistry: registry.source.name,
            sources: [registry.source],
          }),
        );
        const screen = makeTestScreen();
        const run = (words: ReadonlyArray<string>) =>
          runCommand([
            "-C",
            fixture.invoking,
            "--json",
            "--non-interactive",
            "--quiet",
            ...words,
          ]).pipe(
            Effect.provide(Layer.merge(screen.layer, TelemetryClientTest)),
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: fixture.applicationHome } }),
            ),
          );
        const { route } = extensionTypePresentation(type);
        const publish = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(PublishExtensions, "prepare")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const update = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(UpdateExtensions, "prepare")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const publicationFlags = [
          "--owner",
          "@acme",
          "--registry",
          registry.source.name,
          "--visibility",
          "private",
          "--accept-warnings",
          "--backfill",
          "--preview",
          ...(type === "pack" ? ["--include-dependencies"] : []),
        ];
        const excluded = route + "/excluded";
        yield* run([route, "publish", "--exclude", "excluded", ...publicationFlags]);
        yield* run(["publish", "--type", type, "--exclude", excluded, ...publicationFlags]);
        expect(publish).toHaveBeenCalledTimes(2);
        for (const [request] of publish.mock.calls)
          expect(request).toMatchObject({
            owners: ["@acme"],
            types: [type],
            excludes: [excluded],
            registry: Option.some(registry.source.name),
            visibility: Option.some("private"),
            acceptWarnings: true,
            backfill: true,
            preview: true,
            includeDependencies: type === "pack",
          });
        const source = "@acme/" + route + "/selected";
        yield* run([route, "update", "selected", "--source", source, "--reinstall", "--preview"]);
        expect(update).toHaveBeenCalledTimes(1);
        expect(update.mock.calls[0]?.[0]).toMatchObject({
          kind: "configured",
          reinstall: true,
          selector: { resourceType: type, source: Option.some(source), nameFilters: ["selected"] },
        });
      }).pipe(Effect.provide(baseLayer)),
    ),
);
