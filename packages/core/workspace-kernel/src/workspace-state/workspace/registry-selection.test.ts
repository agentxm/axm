import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

import { SettingsSchema, type Settings } from "../desired/settings/schema.js";
import {
  selectRegistry,
  mergeSources,
  type SourceConfigurationSnapshot,
} from "./registry-selection.js";

const settings = (value: unknown): Settings => Schema.decodeUnknownSync(SettingsSchema)(value);

const snapshot = (project: unknown = {}, user: unknown = {}): SourceConfigurationSnapshot => {
  const projectDocument = settings(project);
  const userDocument = settings(user);
  return {
    project: { path: "/project/axm.json", settings: projectDocument },
    user: { path: "/home/.axm/workspace/axm.json", settings: userDocument },
    sources: mergeSources(projectDocument.sources ?? [], userDocument.sources ?? [], [
      {
        name: "agentxm",
        type: "registry",
        location: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
      },
    ]),
  };
};

const corp = { name: "corp", type: "registry", location: "https://registry.corp.test/" };

const selected = (value: SourceConfigurationSnapshot, selector?: string) =>
  Result.map(selectRegistry(value, Option.fromUndefinedOr(selector)), (bound) => ({
    name: bound.name,
    href: bound.endpoint.href,
    reason: bound.reason,
    settingsPath: Option.getOrUndefined(bound.settingsPath),
  }));

describe("selectRegistry", () => {
  it("binds a name both settings layers configure to the project's source", () => {
    expect(
      selected(
        snapshot(
          { sources: [{ ...corp, location: "https://project.corp.test" }] },
          { sources: [corp] },
        ),
        "corp",
      ),
    ).toEqual(
      Result.succeed({
        name: "corp",
        href: "https://project.corp.test",
        reason: "named-source",
        settingsPath: "/project/axm.json",
      }),
    );
  });
});
