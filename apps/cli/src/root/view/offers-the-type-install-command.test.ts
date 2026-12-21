import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { makeFileRegistry } from "@agentxm/registry-client/testing";

import { authoringTypes } from "../../test-support/authoring-fixtures.js";
import { collectCommandPaths } from "../../test-support/command-tree-test-helpers.js";
import {
  makeReadSpecWorkspace,
  readExtensionIndex,
  readMetadataResponse,
} from "../../test-support/read-harness.js";
import { handleView } from "./handler.js";

/**
 * One row per way a command group segment relates to its type name: the
 * ordinary plural (`skills`), a segment equal to the type (`knowledge`), and
 * `mcp-server`, the decisive row, whose segment (`mcps`) differs from its type
 * name, so a suggestion built from the type name alone would not be runnable.
 * Every type's segment comes from the same type-to-route table. `hook` keeps a
 * row because view reads a Hook's published package on its own path.
 */
const routeSpellings = authoringTypes.filter((row) =>
  ["skill", "knowledge", "mcp-server", "hook"].includes(row.type),
);

describe("Install guidance for inspected extensions", () => {
  for (const row of routeSpellings)
    it.effect(`${row.type} is offered the ${row.plural} install route`, () => {
      const registry = row.type === "hook" ? makeFileRegistry() : undefined;
      registry?.writeHook("example", [{ version: "1.0.0" }]);
      const workspace = makeReadSpecWorkspace(
        registry === undefined
          ? {}
          : {
              settings: { sources: [registry.source], defaultRegistry: registry.source.name },
            },
      );
      const fqn = `@acme/${row.plural}/example`;
      return workspace.withRegistry(
        Effect.gen(function* () {
          yield* handleView({ handle: fqn, field: Option.none(), registry: Option.none() });

          expect(workspace.rendererState.results[0]?.result).toMatchObject({
            fqn,
            install: `axm ${row.plural} install ${fqn}`,
          });

          // A suggested route the CLI does not register would mislead the
          // reader, so the offer is checked against the real command tree.
          const registered = yield* collectCommandPaths();
          expect(registered.has(`axm ${row.plural} install`)).toBe(true);
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              workspace.cleanup();
              registry?.cleanup();
            }),
          ),
        ),
        (request) => ({
          body: readMetadataResponse(request.body, {
            ...readExtensionIndex,
            type: row.type,
            name: "example",
          }),
        }),
      );
    });
});
