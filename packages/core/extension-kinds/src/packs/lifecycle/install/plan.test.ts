/**
 * The pack source grammar.
 *
 * `packs install` accepts the shared source grammar, including a registry
 * pattern or a bare name resolved against the configured owner. Reading the
 * grammar is a decision the settled request carries, so these examples parse
 * the request and read the parsed fields — or the refusal — back.
 */

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { RegistryClientFactory } from "@agentxm/registry-client";

import { createDefaultSettings } from "@agentxm/workspace-kernel/workspace-state";
import { handle, WorkspaceReadTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { SourceHostProviders, WorkspaceCatalog } from "@agentxm/workspace-kernel/sources";
import { parsePackInstallRequest } from "./plan.js";

describe("pack install source grammar", () => {
  /**
   * A workspace whose only relevant setting is the owner a bare name resolves
   * to. Reading the grammar resolves no source, so the source, catalog, and
   * Registry ports refuse any use.
   */
  const workspaceOwnedBy = (owner: string) =>
    Layer.mergeAll(
      WorkspaceReadTest({
        baseDir: "/workspace",
        settings: { ...createDefaultSettings(), owner: handle(owner), agents: [] },
      }),
      Layer.mock(SourceHostProviders, {
        cloneUrl: () => Option.none(),
        origin: () => "unused",
      }),
      Layer.mock(WorkspaceCatalog, { workspaceRoot: "/workspace" }),
      Layer.mock(RegistryClientFactory, {}),
      NodeServices.layer,
    );

  const parse = (owner: string, source: string) =>
    Effect.scoped(parsePackInstallRequest({ source, nonInteractive: true })).pipe(
      Effect.provide(workspaceOwnedBy(owner)),
    );

  it.effect("resolves bare pack-name@version with default owner", () =>
    Effect.gen(function* () {
      const parsed = yield* parse("@myorg", "my-pack@^2.0.0");
      expect(parsed.owner).toEqual(Option.some("@myorg"));
      expect(parsed.packName).toEqual(Option.some("my-pack"));
      expect(parsed.versionRange).toEqual(Option.some("^2.0.0"));
      expect(parsed.resolvedInput).toBe("@myorg/packs/my-pack@^2.0.0");
    }),
  );
});
