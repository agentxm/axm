import {
  detectedPackageName,
  type DiscoverExtensionsResult,
} from "@agentxm/workspace-features/discovery";
import {
  publicRecoveryValue,
  credentialFreeLocatorRecoveryValue,
  recoveryPositional,
  recoveryOption,
  recoverySwitch,
  type CommandInvocationArgument,
} from "@agentxm/workspace-kernel/operations";
import { conditionDoc, count, inventoryDoc, type Lines } from "../../screen/index.js";

type Candidate = DiscoverExtensionsResult["packages"][number]["extensions"][number];

const safe = (text: string) => text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "�");

const sourceText = ({ source, extension }: Candidate) => {
  switch (source.type) {
    case "registry":
      return extension?.resolution.type === "registry"
        ? `${source.url.href} ${extension.resolution.version}`
        : source.url.href;
    case "git":
      return `${source.url.href}${source.revision === undefined ? "" : `#${source.revision}`}${source.path === undefined ? "" : ` / ${source.path}`}`;
    case "path":
      return `project / ${source.path}`;
    case "package":
      return source.path;
  }
};

const evidence = (entry: Candidate) =>
  [
    entry.embedded === true ? "Embedded" : entry.embedded === null ? "Embedded unknown" : undefined,
    entry.recommended ? "Recommended" : undefined,
    entry.official === true ? "Official" : entry.official === null ? "Official unknown" : undefined,
    entry.attestedBy.includes("extension") ? "Extension declares support" : undefined,
    entry.resolved ? "Resolved" : "Unresolved",
    entry.reason,
    ...entry.conflicts,
  ]
    .filter((value) => value !== undefined)
    .join(", ");

const preview = (argv: readonly string[], name: string) => {
  const [, route, action, locator, ...options] = argv;
  if (!route || !action || !locator) return [];
  const args: CommandInvocationArgument[] = [
    recoveryPositional(credentialFreeLocatorRecoveryValue(locator)),
  ];
  for (let i = 0; i < options.length; i++) {
    const flag = options[i];
    if (flag === "--preview") args.push(recoverySwitch(flag, true));
    else {
      const value = options[++i];
      if (flag === undefined || value === undefined) return [];
      args.push(recoveryOption(flag, publicRecoveryValue(value)));
    }
  }
  return [
    {
      description: `Preview ${safe(name)}`,
      invocation: { command: [route, action], arguments: args },
    },
  ];
};

export const discoverDoc = (result: DiscoverExtensionsResult): Lines => {
  const { coverage, diagnostics, candidateCount, totalDetected } = result.document;
  const rows = result.packages.flatMap((pkg) =>
    pkg.extensions.map((entry) => ({
      package: safe(
        `${detectedPackageName(pkg)} (${pkg.detectedPackage.type} / ${pkg.keys.join(", ")})`,
      ),
      name: safe([entry.ref, entry.nativeName].filter(Boolean).join(" / ")),
      entry,
    })),
  );
  const summary = `${count(candidateCount, "candidate")} for ${result.document.count} of ${count(totalDetected, "detected package")}. Local inspection ${coverage.local}. Community ${coverage.community.replaceAll("-", " ")}.`;
  return inventoryDoc({
    rows,
    columns: [
      { header: "Extension", role: "name", priority: "required", value: (row) => row.name },
      { header: "For package", priority: "required", value: (row) => row.package },
      { header: "Source", priority: "required", value: (row) => safe(sourceText(row.entry)) },
      { header: "Evidence", priority: "required", value: (row) => evidence(row.entry) },
    ],
    summary: [summary],
    conditions: [
      ...(rows.length === 0 && diagnostics.length > 0
        ? [conditionDoc({ tone: "info", title: summary })]
        : []),
      ...diagnostics.map((diagnostic) =>
        conditionDoc({
          tone: "warn",
          title: safe(
            [
              diagnostic.ecosystem,
              ...diagnostic.keys,
              diagnostic.path,
              diagnostic.index === undefined ? undefined : `agentExtensions[${diagnostic.index}]`,
              diagnostic.reason,
            ]
              .filter(Boolean)
              .join(" / "),
          ),
          body: [diagnostic.recovery],
        }),
      ),
    ],
    next: rows.flatMap(({ name, entry }) => entry.previews.flatMap((argv) => preview(argv, name))),
    empty: { statement: summary },
  });
};
