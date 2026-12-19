import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";
import { captureHelpDoc } from "../../test-support/command-tree-test-helpers.js";
import { toJsonHelpDoc } from "../../cli-runtime/index.js";
import { presentBuiltInOutput } from "../../built-in-output.js";
import { humanScreenLayer, makeRecordingStreams } from "../../test-support/screen-harness.js";
import { displayWidth, stripTerminalFormatting } from "../../screen/width.js";

export const specification = defineSpecification({
  requirement: "cli/help/groups-type-commands-by-purpose",
  title: "Extension command groups separate management from authoring",
  statement:
    "Each extension type shall present management before authoring, order the shared management commands as install, update, uninstall, list, show, check, enable, and disable, then its additional management commands, and order authoring as new, import when supported, additional authoring commands, and publish. Human and machine help shall preserve these groups and order. Expressive root help shall identify the seven type commands with their extension headings while keeping command names undecorated in machine help.",
  class: "functional",
  role: "experience",
  goals: ["knowledge-access", "extension-adoption"],
  methods: ["contract", "decision-table"],
  derivedFrom: ["cli/command-help-is-complete"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const roles = [
  { type: "skills", manage: ["handoff"], author: ["import"] },
  { type: "subagents", manage: [], author: ["import"] },
  { type: "mcps", manage: ["add", "adopt"], author: ["import"] },
  { type: "rules", manage: [], author: [] },
  { type: "hooks", manage: ["configure"], author: ["import", "test", "export"] },
  { type: "knowledge", manage: ["concepts"], author: ["lint"] },
  { type: "packs", manage: ["add", "remove"], author: ["unpack"] },
];

it.effect("keeps type descriptions aligned and machine routes literal", () =>
  Effect.gen(function* () {
    const helpDoc = yield* captureHelpDoc([]);
    const streams = makeRecordingStreams({ stdoutIsTTY: true });
    yield* presentBuiltInOutput(
      { _tag: "Help", reason: "Requested", commandPath: ["axm"], helpDoc },
      { helpRequest: undefined },
    ).pipe(Effect.provide(humanScreenLayer(streams)));
    const lines = streams.lines("stdout").map(stripTerminalFormatting);
    const group = toJsonHelpDoc(helpDoc).subcommands?.find(
      (entry) => entry.group === "EXTENSION TYPES",
    );
    expect(group?.commands.map(({ name }) => name).sort()).toEqual(
      roles.map(({ type }) => type).sort(),
    );
    const columns = [
      "⚡ skills",
      "🤖 subagents",
      "🔌 mcps",
      "📏 rules",
      "🪝 hooks",
      "📚 knowledge",
      "📦 packs",
    ].map((label) => {
      const line = lines.find((row) => row.trimStart().startsWith(label + " "));
      expect(line).toBeDefined();
      return displayWidth(line?.match(/^\s*\S+ \S+\s+/u)?.[0] ?? "");
    });
    expect(new Set(columns).size).toBe(1);
  }),
);

for (const role of roles) {
  it.effect(`groups ${role.type} commands by their purpose`, () =>
    Effect.gen(function* () {
      const help = toJsonHelpDoc(yield* captureHelpDoc([role.type]));
      expect(
        help.subcommands?.map(({ group, commands }) => ({
          group,
          names: commands.map(({ name }) => name),
        })),
      ).toEqual([
        {
          group: role.type === "mcps" ? "MANAGE CONNECTIONS" : `MANAGE ${role.type.toUpperCase()}`,
          names: [
            "install",
            "update",
            "uninstall",
            "list",
            "show",
            "check",
            "enable",
            "disable",
            ...role.manage,
          ],
        },
        {
          group: role.type === "mcps" ? "AUTHOR EXTENSIONS" : `AUTHOR ${role.type.toUpperCase()}`,
          names: ["new", ...role.author, "publish"],
        },
      ]);
    }),
  );
}
