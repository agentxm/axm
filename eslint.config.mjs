import effectEslint from "@effect/eslint-plugin";
import nxPlugin from "@nx/eslint-plugin";
import tseslint from "typescript-eslint";
import * as jsoncParser from "jsonc-eslint-parser";
import { capabilityBoundaries } from "@agentxm/workspace-conventions/capability-boundaries";
import { sliceBoundaries } from "./tools/architecture/slices.mjs";
import {
  capabilityAllows,
  capabilityElements,
  capabilityFileDescriptors,
  capabilitySourceFiles,
  policyExternalModules,
  sourceResolverConditions,
} from "./tools/architecture/config.mjs";

const axmPolicyPlugin = {
  rules: {
    // Use the upstream rule under a distinct key so another import policy cannot replace it.
    "settlement-authority": tseslint.plugin.rules["no-restricted-imports"],
    "observation-authority": tseslint.plugin.rules["no-restricted-imports"],
    "admitted-file-authority": tseslint.plugin.rules["no-restricted-imports"],
    "published-package-selection": tseslint.plugin.rules["no-restricted-imports"],
    "native-root-selection": tseslint.plugin.rules["no-restricted-imports"],
    "directory-read-lifetime": tseslint.plugin.rules["no-restricted-imports"],
    "transaction-observation-lifetime": tseslint.plugin.rules["no-restricted-imports"],
    "workspace-transition-documents": tseslint.plugin.rules["no-restricted-imports"],
    "content-confirmation": tseslint.plugin.rules["no-restricted-imports"],
    "independent-source-read": tseslint.plugin.rules["no-restricted-imports"],
    "phase-lifetime": tseslint.plugin.rules["no-restricted-imports"],
    "observation-prerequisite": tseslint.plugin.rules["no-restricted-imports"],
    "observation-bootstrap": tseslint.plugin.rules["no-restricted-imports"],
    "preparation-resource": tseslint.plugin.rules["no-restricted-imports"],
    "observation-storage": tseslint.plugin.rules["no-restricted-imports"],
    "observation-model": tseslint.plugin.rules["no-restricted-imports"],
    "no-terminal-control-literals": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          screen:
            "Terminal controls belong to Screen; handlers emit semantic documents and interactions.",
        },
      },
      create(context) {
        const check = (node, value) => {
          if (typeof value === "string" && (value.includes("\u001b") || value.includes("\u009b"))) {
            context.report({ node, messageId: "screen" });
          }
        };
        return {
          Literal(node) {
            check(node, node.value);
          },
          TemplateElement(node) {
            check(node, node.value.cooked);
          },
        };
      },
    },
    "no-spelled-separator": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          painter:
            "The painter owns the separator between facts (docs/architecture/commands/terminal-design.md): pass the facts as summary parts, or write the clause as prose.",
        },
      },
      // A middle dot or a spaced dash between two facts is the glyph set's
      // separator; spelling it in a view bypasses ASCII mode and the wrap
      // rule that keeps a separator on the line of the fact before it.
      create(context) {
        const spelled = / \u00b7 | \u2014 | \u2013 | - /u;
        const check = (node, value) => {
          if (typeof value === "string" && spelled.test(value)) {
            context.report({ node, messageId: "painter" });
          }
        };
        return {
          Literal(node) {
            check(node, node.value);
          },
          TemplateElement(node) {
            check(node, node.value.cooked);
          },
        };
      },
    },
    "no-layout-blank": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          painter:
            "The painter owns vertical spacing: a blank node only separates two paragraphs of authored prose, never result blocks. Use a section, an inset paragraph, or teach the painter the rule.",
        },
      },
      // A `{ _tag: "blank" }` literal is allowed only as an element of an array
      // literal whose neighbouring elements are both paragraph literals. Any
      // other position, such as a conditional spread or a join between
      // computed groups, arranges blocks the painter spaces itself.
      create(context) {
        const unwrap = (node) =>
          node?.type === "TSAsExpression" || node?.type === "TSSatisfiesExpression"
            ? unwrap(node.expression)
            : node;
        const tagOf = (node) => {
          const object = unwrap(node);
          if (object?.type !== "ObjectExpression") return undefined;
          for (const property of object.properties) {
            if (
              property.type === "Property" &&
              !property.computed &&
              ((property.key.type === "Identifier" && property.key.name === "_tag") ||
                (property.key.type === "Literal" && property.key.value === "_tag"))
            ) {
              const value = unwrap(property.value);
              return value?.type === "Literal" ? value.value : undefined;
            }
          }
          return undefined;
        };
        const separatesProse = (object) => {
          let element = object;
          while (
            element.parent?.type === "TSAsExpression" ||
            element.parent?.type === "TSSatisfiesExpression"
          ) {
            element = element.parent;
          }
          const array = element.parent;
          if (array?.type !== "ArrayExpression") return false;
          const index = array.elements.indexOf(element);
          return (
            tagOf(array.elements[index - 1]) === "paragraph" &&
            tagOf(array.elements[index + 1]) === "paragraph"
          );
        };
        return {
          ObjectExpression(node) {
            if (tagOf(node) === "blank" && !separatesProse(node)) {
              context.report({ node, messageId: "painter" });
            }
          },
        };
      },
    },
    "no-unbounded-io": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          bounded:
            "This variable-cardinality I/O surface requires an evidence-backed concurrency bound.",
        },
      },
      create(context) {
        return {
          Property(node) {
            if (
              node.key.type === "Identifier" &&
              node.key.name === "concurrency" &&
              node.value.type === "Literal" &&
              node.value.value === "unbounded"
            ) {
              context.report({ node, messageId: "bounded" });
            }
          },
        };
      },
    },
    "no-command-defect-exit": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          outcome:
            "Return a typed command outcome or failure; Effect.die is for violated invariants, not CLI exit status.",
        },
      },
      create(context) {
        const effectNamespaces = new Set();
        return {
          ImportDeclaration(node) {
            if (node.source.value !== "effect/Effect") return;
            for (const specifier of node.specifiers) {
              if (specifier.type === "ImportNamespaceSpecifier") {
                effectNamespaces.add(specifier.local.name);
              } else if (
                specifier.type === "ImportSpecifier" &&
                specifier.imported.type === "Identifier" &&
                specifier.imported.name === "die"
              ) {
                context.report({ node: specifier, messageId: "outcome" });
              }
            }
          },
          MemberExpression(node) {
            if (node.object.type !== "Identifier" || !effectNamespaces.has(node.object.name)) {
              return;
            }
            const property = node.computed
              ? node.property.type === "Literal"
                ? node.property.value
                : undefined
              : node.property.type === "Identifier"
                ? node.property.name
                : undefined;
            if (property === "die") context.report({ node, messageId: "outcome" });
          },
        };
      },
    },
    "no-direct-process-output": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          processStream:
            "Route CLI output through Screen instead of writing process.{{stream}} directly.",
          console: "Route CLI output through Screen instead of the global console.",
        },
      },
      create(context) {
        return {
          CallExpression(node) {
            const callee = node.callee;
            if (callee.type !== "MemberExpression" || callee.computed) return;
            if (callee.object.type === "Identifier" && callee.object.name === "console") {
              context.report({ node, messageId: "console" });
              return;
            }
            if (
              callee.property.type === "Identifier" &&
              callee.property.name === "write" &&
              callee.object.type === "MemberExpression" &&
              !callee.object.computed &&
              callee.object.object.type === "Identifier" &&
              callee.object.object.name === "process" &&
              callee.object.property.type === "Identifier" &&
              (callee.object.property.name === "stdout" || callee.object.property.name === "stderr")
            ) {
              context.report({
                node,
                messageId: "processStream",
                data: { stream: callee.object.property.name },
              });
            }
          },
        };
      },
    },
    "no-result-stream": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          buffered:
            "Ordinary --json output is one document; streaming requires a future explicit output mode.",
        },
      },
      // Bans the `resultStream` binding, member, and property key. Comments and
      // ordinary string data are deliberately out of scope: the policy governs
      // the streaming result shape, not the word.
      create(context) {
        const reportLiteralKey = (node) => {
          if (node.type === "Literal" && node.value === "resultStream") {
            context.report({ node, messageId: "buffered" });
          }
        };
        return {
          Identifier(node) {
            if (node.name === "resultStream") {
              context.report({ node, messageId: "buffered" });
            }
          },
          MemberExpression(node) {
            if (node.computed) reportLiteralKey(node.property);
          },
          Property(node) {
            if (!node.computed) reportLiteralKey(node.key);
          },
        };
      },
    },
    "no-effect-prompt": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          screen:
            "Ask through Screen.ask: Effect's Prompt widgets paint outside the painter and cannot take the gutter, the key hints, or the terminal's height.",
        },
      },
      create(context) {
        const CLI = "effect/cli";
        const namespaces = new Set();
        const isPromptModule = (source) => source?.value === `${CLI}/Prompt`;
        const isCliModule = (source) => source?.value === CLI;
        const isPromptKey = (node) =>
          (node.type === "Identifier" && node.name === "Prompt") ||
          (node.type === "Literal" && node.value === "Prompt");
        const dynamicSource = (node) => {
          const value = node?.type === "AwaitExpression" ? node.argument : node;
          return value?.type === "ImportExpression" ? value.source : undefined;
        };
        const destructuresPrompt = (pattern) =>
          pattern.type === "ObjectPattern" &&
          pattern.properties.some(
            (property) => property.type === "Property" && isPromptKey(property.key),
          );
        return {
          ImportDeclaration(node) {
            if (isPromptModule(node.source)) {
              context.report({ node, messageId: "screen" });
              return;
            }
            if (!isCliModule(node.source)) return;
            for (const specifier of node.specifiers) {
              if (specifier.type === "ImportNamespaceSpecifier") {
                namespaces.add(specifier.local.name);
              } else if (
                specifier.type === "ImportSpecifier" &&
                specifier.imported.type === "Identifier" &&
                specifier.imported.name === "Prompt"
              ) {
                context.report({ node: specifier, messageId: "screen" });
              }
            }
          },
          MemberExpression(node) {
            if (!isPromptKey(node.property)) return;
            const source = dynamicSource(node.object);
            if (
              (node.object.type === "Identifier" && namespaces.has(node.object.name)) ||
              isCliModule(source)
            ) {
              context.report({ node, messageId: "screen" });
            }
          },
          ExportNamedDeclaration(node) {
            if (isPromptModule(node.source)) {
              context.report({ node, messageId: "screen" });
              return;
            }
            if (
              isCliModule(node.source) &&
              node.specifiers.some((specifier) => isPromptKey(specifier.local))
            ) {
              context.report({ node, messageId: "screen" });
            }
          },
          ExportAllDeclaration(node) {
            if (isPromptModule(node.source)) context.report({ node, messageId: "screen" });
          },
          ImportExpression(node) {
            if (isPromptModule(node.source)) context.report({ node, messageId: "screen" });
          },
          VariableDeclarator(node) {
            const source = dynamicSource(node.init);
            if (node.id.type === "Identifier" && isCliModule(source)) {
              namespaces.add(node.id.name);
              return;
            }
            if (!destructuresPrompt(node.id)) return;
            if (
              (node.init?.type === "Identifier" && namespaces.has(node.init.name)) ||
              isCliModule(source)
            ) {
              context.report({ node, messageId: "screen" });
            }
          },
          AssignmentExpression(node) {
            if (node.left.type === "Identifier" && isCliModule(dynamicSource(node.right))) {
              namespaces.add(node.left.name);
            }
          },
        };
      },
    },
    "no-terminal-read-input": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          owner:
            "Acquire Terminal.readInput only in screen/interaction.ts so each interaction has one scoped input owner.",
        },
      },
      create(context) {
        const isReadInput = (node) =>
          (node.type === "Identifier" && node.name === "readInput") ||
          (node.type === "Literal" && node.value === "readInput");
        return {
          MemberExpression(node) {
            if (isReadInput(node.property)) context.report({ node, messageId: "owner" });
          },
          VariableDeclarator(node) {
            if (
              node.id.type === "ObjectPattern" &&
              node.id.properties.some(
                (property) => property.type === "Property" && isReadInput(property.key),
              )
            ) {
              context.report({ node, messageId: "owner" });
            }
          },
        };
      },
    },
    "no-hand-written-object-guard": {
      meta: {
        type: "suggestion",
        schema: [],
        messages: {
          predicate:
            "Use Predicate.isObject or Predicate.isReadonlyObject from effect/Predicate instead of a hand-written non-null, non-array object guard.",
        },
      },
      // Reports one `&&` chain that tests the same operand for
      // `typeof x === "object"`, `x !== null` and `!Array.isArray(x)`, and the
      // negated `||` chain (`typeof x !== "object" || x === null ||
      // Array.isArray(x)`), in any order and alongside other conditions.
      create(context) {
        const text = (node) => context.sourceCode.getText(node);
        const operands = (node, operator) =>
          node.type === "LogicalExpression" && node.operator === operator
            ? [...operands(node.left, operator), ...operands(node.right, operator)]
            : [node];
        const comparedSubject = (node, operators, matches) => {
          if (node.type !== "BinaryExpression" || !operators.includes(node.operator)) return;
          if (matches(node.right)) return node.left;
          if (matches(node.left)) return node.right;
        };
        const typeofSubject = (node, operators) => {
          const subject = comparedSubject(
            node,
            operators,
            (side) => side.type === "Literal" && side.value === "object",
          );
          return subject?.type === "UnaryExpression" && subject.operator === "typeof"
            ? text(subject.argument)
            : undefined;
        };
        const nullSubject = (node, operators) => {
          const subject = comparedSubject(
            node,
            operators,
            (side) => side.type === "Literal" && side.raw === "null",
          );
          return subject === undefined ? undefined : text(subject);
        };
        const isArraySubject = (node) =>
          node.type === "CallExpression" &&
          node.callee.type === "MemberExpression" &&
          !node.callee.computed &&
          node.callee.object.type === "Identifier" &&
          node.callee.object.name === "Array" &&
          node.callee.property.type === "Identifier" &&
          node.callee.property.name === "isArray" &&
          node.arguments.length === 1
            ? text(node.arguments[0])
            : undefined;
        const forms = {
          "&&": {
            typeof: (node) => typeofSubject(node, ["===", "=="]),
            null: (node) => nullSubject(node, ["!==", "!="]),
            array: (node) =>
              node.type === "UnaryExpression" && node.operator === "!"
                ? isArraySubject(node.argument)
                : undefined,
          },
          "||": {
            typeof: (node) => typeofSubject(node, ["!==", "!="]),
            null: (node) => nullSubject(node, ["===", "=="]),
            array: isArraySubject,
          },
        };
        return {
          LogicalExpression(node) {
            const form = forms[node.operator];
            if (form === undefined) return;
            if (
              node.parent.type === "LogicalExpression" &&
              node.parent.operator === node.operator
            ) {
              return;
            }
            const parts = operands(node, node.operator);
            const subjects = (test) => new Set(parts.map(test).filter((s) => s !== undefined));
            const typed = subjects(form.typeof);
            const nonNull = subjects(form.null);
            for (const subject of subjects(form.array)) {
              if (typed.has(subject) && nonNull.has(subject)) {
                context.report({ node, messageId: "predicate" });
                return;
              }
            }
          },
        };
      },
    },
  },
};

/**
 * Module boundaries.
 *
 * Tags come from the project graph: `type:*`, `role:*`, `scope:*`, and
 * `release:cli` are authored in each project.json; `domain:*` is inferred from
 * placement by scripts/placement-tags-plugin.ts. Every matching constraint is
 * enforced independently, so the strategic (domain) and technical (role)
 * matrices intersect and a later permissive row never overrides an earlier one.
 */
const moduleBoundaryOptions = {
  banTransitiveDependencies: true,
  allow: [
    "^.*/eslint(\\.base)?\\.config\\.[cm]?js$",
    // Subprocess e2e fixtures (apps/cli-e2e/src/fixtures/*.mjs) observe the
    // CLI package's built shipped surface by path, and drive it through the
    // built contracts it observes.
    "^\\.\\./\\.\\./\\.\\./cli/dist/",
    "^\\.\\./\\.\\./\\.\\./\\.\\./packages/core/workspace-kernel/dist/",
  ],
};

// Product packages that the end-to-end and test-support projects observe only
// as shipped artifacts, never as imported code.
const productScopeBans = [
  "scope:extension-content",
  "scope:extension-model",
  "scope:registry-client",
  "scope:registry-protocol",
  "scope:workspace-kernel",
  "scope:extension-kinds",
  "scope:workspace-features",
];

// Technical roles: dependencies point inward and never back toward the
// application. Features are peers; capabilities may use lower integrations.
const runtimeRoleDependencies = {
  "role:application": ["role:feature", "role:capability", "role:integration", "role:contract"],
  "role:feature": ["role:capability", "role:integration", "role:contract"],
  "role:capability": ["role:capability", "role:integration", "role:contract"],
  // Integrations may also compose the leaf content library and generic host
  // primitives. Both have narrower dependency budgets under their own scope.
  "role:integration": [
    "role:integration",
    "role:contract",
    "scope:extension-content",
    "scope:host-primitives",
  ],
  "role:contract": ["role:contract"],
};

// Strategic direction: core may use supporting and generic; supporting may use
// generic plus the exact contract seams and the leaf content library; generic
// depends on nothing of AXM.
const domainDependencies = {
  "domain:core": ["domain:core", "domain:supporting", "domain:generic"],
  "domain:supporting": [
    "domain:supporting",
    "domain:generic",
    "scope:extension-model",
    "scope:registry-protocol",
    "scope:extension-content",
  ],
  "domain:generic": ["domain:generic"],
};

/**
 * `production: true` keeps every runtime role's own source away from
 * role:tooling so the engineering libraries under tools/ never enter runtime;
 * `production: false` lets test-purpose files inside runtime packages compose
 * them.
 */
const moduleBoundaryConstraints = ({ production }) => [
  { sourceTag: "type:app", onlyDependOnLibsWithTags: ["type:lib"] },
  { sourceTag: "type:lib", onlyDependOnLibsWithTags: ["type:lib"] },
  { sourceTag: "type:tooling", onlyDependOnLibsWithTags: ["type:lib"] },
  {
    sourceTag: "type:e2e",
    onlyDependOnLibsWithTags: ["type:lib"],
    notDependOnLibsWithTags: productScopeBans,
  },
  {
    sourceTag: "scope:test",
    onlyDependOnLibsWithTags: ["type:lib"],
    notDependOnLibsWithTags: productScopeBans,
  },
  ...Object.entries(domainDependencies).map(([sourceTag, targets]) => ({
    sourceTag,
    onlyDependOnLibsWithTags: production ? targets : [...targets, "role:tooling"],
  })),
  // Runtime roles list no role:tooling target, so production source can never
  // import a tooling library directly. A transitive notDependOnLibsWithTags ban
  // is deliberately absent: colocated specifications and tests import the
  // specification-metadata and test-support tooling libraries, those imports
  // are project-graph edges, and a transitive ban would flag every runtime
  // consumer of a library that merely tests itself.
  ...Object.entries(runtimeRoleDependencies).map(([sourceTag, targets]) => ({
    sourceTag,
    onlyDependOnLibsWithTags: production ? targets : [...targets, "role:tooling"],
  })),
  { sourceTag: "role:e2e", onlyDependOnLibsWithTags: ["role:tooling", "role:contract"] },
  { sourceTag: "role:tooling", onlyDependOnLibsWithTags: ["type:lib"] },
  // Stable asymmetric contract boundary the role matrix cannot express: the
  // shared model depends on nothing, the Registry protocol only on the model.
  // Colocated specifications inside either contract import the shared
  // specification-metadata tooling library, so test-purpose files may reach
  // role:tooling while runtime code keeps the exact seam.
  {
    sourceTag: "scope:extension-model",
    onlyDependOnLibsWithTags: production
      ? ["scope:extension-model"]
      : ["scope:extension-model", "role:tooling"],
    allowedExternalImports: [
      "effect",
      "effect/**",
      "packageurl-js",
      "semver",
      "spdx-expression-parse",
      // Test-runner imports inside the package's own test files.
      "vitest",
      "vitest/**",
      "@effect/vitest",
      "@fast-check/vitest",
    ],
  },
  {
    sourceTag: "scope:registry-protocol",
    onlyDependOnLibsWithTags: production
      ? ["scope:registry-protocol", "scope:extension-model"]
      : ["scope:registry-protocol", "scope:extension-model", "role:tooling"],
  },
  // Content behavior is a leaf: it reads the model and nothing else, so the
  // Registry implementation and integrations can consume it without pulling
  // workspace or transport packages.
  {
    sourceTag: "scope:extension-content",
    onlyDependOnLibsWithTags: production
      ? ["scope:extension-content", "scope:extension-model"]
      : ["scope:extension-content", "scope:extension-model", "scope:specification-metadata"],
  },
  // Workspace tiers: features use kinds and the kernel, kinds use the kernel.
  // The kernel and the kinds share role:capability, so the role matrix alone
  // would let the kernel reach a kind; these rows keep both tiers below the
  // ones built on them, test files included.
  {
    sourceTag: "scope:workspace-kernel",
    notDependOnLibsWithTags: ["scope:extension-kinds", "scope:workspace-features"],
  },
  {
    sourceTag: "scope:extension-kinds",
    notDependOnLibsWithTags: ["scope:workspace-features"],
  },
];

/**
 * The CLI handler boundary's only non-test exceptions.
 *
 * A handler parses, calls a feature or capability application API, and
 * renders. A command family that owns no feature — because the thing it
 * drives has none above it — is named here rather than the restriction being
 * widened for every handler.
 * `scripts/composition-root-lint-exceptions.test.ts` exercises the restriction.
 */
const cliHandlerBoundaryExceptions = [
  // `cache *` is a CLI-adapter-only command family: the archive cache is the
  // Registry client's own on-disk store, and no feature owns it.
  "apps/cli/src/root/cache/**",
];

// Screen is the terminal boundary for every handler, including cache commands.
const cliTerminalImportPatterns = [
  {
    group: [
      "**/screen/frame.js",
      "**/screen/streams.js",
      "**/screen/interaction.js",
      "**/screen/ask/run.js",
      "**/screen/wait/run.js",
      "**/screen/terminal-style.js",
      "**/screen/scene.js",
      "effect/Terminal",
      "effect/Console",
      "node:tty",
      "node:readline",
    ],
    message:
      "Handlers use Screen and typed documents; terminal geometry, streams and input are owned by Screen.",
  },
  {
    group: ["**/screen/index.js"],
    importNames: [
      "Frame",
      "FrameLive",
      "OutputStreams",
      "OutputStreamsLive",
      "makeTestOutputStreams",
      "stderrIsTTY",
      "paintScene",
      "paintLivePart",
      "runWait",
      "runStaticWait",
      "InteractiveScreen",
      "MachineScreen",
    ],
    message:
      "Handlers use Screen and emitResult; terminal composition belongs to runtime adapters.",
  },
];

// The workspace tiers publish nested slice entries such as
// `@agentxm/workspace-kernel/settlement/live`, which the one-level
// `@agentxm/*/<entry>` patterns do not reach. Restricted-import groups are
// gitignore patterns without brace expansion, so each package is named.
const workspaceTierSubpaths = (entry) =>
  ["workspace-kernel", "extension-kinds", "workspace-features"].map(
    (name) => `@agentxm/${name}/**/${entry}`,
  );

/**
 * Feature test fixtures that bind their specifications to the real workspace
 * over a throwaway directory, so they compose kernel and kinds `/live` Layers
 * the way the composition root does.
 */
const featureLiveFixtures = [
  // Published deterministic fixtures: each composes the real services its
  // package's specifications observe.
  "packages/core/workspace-features/src/knowledge-query/testing.ts",
  "packages/core/workspace-features/src/inspection/testing.ts",
  "packages/core/workspace-features/src/configuration/testing.ts",
  // A lint run reads a real workspace through the state and projection
  // services; a fixture that stubbed them would be linting itself.
  "packages/core/workspace-features/src/linting/testing.ts",
  // The shared feature test world composes `@agentxm/extension-kinds/live` and
  // the kernel `/live` entries by package name over a throwaway workspace.
  "packages/core/workspace-features/src/testing/workspace-world.ts",
];

const testPurposeFiles = [
  // Test support is excluded from every library build and from the published
  // files; what it composes is test wiring, not product code.
  "**/src/**/test-support/**/*.ts",
  // Gallery fixture modules are discovered by the gallery test and the lab.
  "**/*.gallery.ts",
  // The never-published terminal design lab composes the gallery and the
  // shared key-step grammar from test support.
  "apps/cli/scripts/lab/**/*.ts",
  "**/*.test.ts",
  "**/*.test.tsx",
  "**/*.test.cts",
  "**/*.test.mts",
  "**/*.spec.ts",
  "**/*.spec.tsx",
  "**/*.spec.cts",
  "**/*.spec.mts",
];

// Workspace-state exposes admission and integrity ports to their domain owners.
const observationOwnerPolicy = (rule, importNames, owners) => ({
  files: ["{apps,packages}/**/src/**/*.{ts,tsx}"],
  ignores: [...testPurposeFiles, "**/testing.ts", "**/testing/**", ...owners],
  plugins: { "axm-policy": axmPolicyPlugin },
  rules: {
    [`axm-policy/${rule}`]: [
      "error",
      {
        patterns: [
          {
            regex:
              "(?:^@agentxm/extension-content$|^@agentxm/workspace-kernel/(?:workspace-state|operations|settlement|locations(?:/live)?)$|(?:^|/)(?:(?:workspace-state|operations|locations|settlement)/index|settlement/scope|locations/live|native-authority-roots|initialized-documents|file-versions|admitted-file|directory-listings|transaction-observations|transaction-file-reads|workspace-operations|read-phase|observation-cell|observation-prerequisite|verified-file-reads|syntax)\\.js$)",
            importNames,
            allowTypeImports: true,
            message:
              "Workspace observation authority belongs to the execution or verification owner.",
          },
        ],
      },
    ],
  },
});

export default [
  ...nxPlugin.configs["flat/base"],
  ...nxPlugin.configs["flat/typescript"],
  ...nxPlugin.configs["flat/javascript"],
  {
    ignores: [
      "**/dist/**",
      "**/out-tsc/**",
      "**/build/**",
      "**/node_modules/**",
      "agent_extensions/**",
      ".axm/cache/**",
      ".claude/worktrees/**",
      "**/.wrangler-artifacts/**",
      "**/vite.config.*.timestamp*",
      "**/vitest.config.*.timestamp*",
    ],
  },
  {
    files: [
      "**/*.ts",
      "**/*.tsx",
      "**/*.mts",
      "**/*.cts",
      "**/*.js",
      "**/*.jsx",
      "**/*.mjs",
      "**/*.cjs",
    ],
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          ...moduleBoundaryOptions,
          enforceBuildableLibDependency: true,
          depConstraints: moduleBoundaryConstraints({ production: true }),
        },
      ],
    },
  },
  {
    // These diagnostic consumers inspect the CLI's published automation
    // contract. Runtime packages still cannot depend on an application, and
    // these tooling consumers may not reach an internal CLI module.
    files: [
      "scripts/trace-inspect.ts",
      "benchmarks/observability.ts",
      "benchmarks/observability-process.ts",
      "benchmarks/mixed-workspace-trace.ts",
    ],
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          ...moduleBoundaryOptions,
          allow: [...moduleBoundaryOptions.allow, "^axm\\.sh/runtime$"],
          enforceBuildableLibDependency: true,
          depConstraints: moduleBoundaryConstraints({ production: true }),
        },
      ],
    },
  },
  {
    // Configuration composes source-only tooling projects. A rule module needs
    // no npm package or compiler alias merely because Nx gives its tests a task.
    files: ["eslint.config.mjs"],
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          ...moduleBoundaryOptions,
          allow: [
            ...moduleBoundaryOptions.allow,
            "./tools/architecture/config.mjs",
            "./tools/architecture/slices.mjs",
          ],
          depConstraints: moduleBoundaryConstraints({ production: true }),
        },
      ],
    },
  },
  {
    // Tests and specifications inside buildable libraries may compose the
    // non-buildable engineering libraries under tools/ (role:tooling). Runtime
    // code keeps the strict block above; this block relaxes only buildability
    // and the tooling ban, for test-purpose files.
    files: testPurposeFiles,
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          ...moduleBoundaryOptions,
          enforceBuildableLibDependency: false,
          depConstraints: moduleBoundaryConstraints({ production: false }),
        },
      ],
    },
  },
  {
    // Progress-comparison evidence uses the same published machine schema as
    // its diagnostic consumer, without admitting internal application imports.
    files: ["scripts/observability-benchmark.test.ts"],
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          ...moduleBoundaryOptions,
          allow: [...moduleBoundaryOptions.allow, "^axm\\.sh/runtime$"],
          enforceBuildableLibDependency: false,
          depConstraints: moduleBoundaryConstraints({ production: false }),
        },
      ],
    },
  },
  {
    // Every project's Vitest configuration composes the shared execution
    // profile and reporting by package name. Configuration is not product
    // source, so these two entries are exempt there and nowhere else.
    files: ["**/vitest*.config.ts"],
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          ...moduleBoundaryOptions,
          allow: [
            ...moduleBoundaryOptions.allow,
            "^@agentxm/test-reporting/(execution|reporting)$",
          ],
          enforceBuildableLibDependency: true,
          depConstraints: moduleBoundaryConstraints({ production: true }),
        },
      ],
    },
  },
  {
    // string-argv 0.4 publishes import-only exports. Nx 23 resolves npm
    // package manifests through require conditions and cannot distinguish it
    // from Effect CLI's transitive 0.3 copy. This sole consumer declares the
    // 0.4 dependency directly and runs as ESM; keep the exception local.
    files: ["apps/cli/src/command-help-is-complete.spec.ts"],
    rules: {
      "@nx/enforce-module-boundaries": [
        "error",
        {
          ...moduleBoundaryOptions,
          allow: [...moduleBoundaryOptions.allow, "^string-argv$"],
          enforceBuildableLibDependency: false,
          depConstraints: moduleBoundaryConstraints({ production: false }),
        },
      ],
    },
  },
  {
    // Manifest fidelity: build inputs and each buildable package's
    // package.json must agree. Missing, obsolete, and mismatched entries
    // fail lint instead of surfacing at publish time.
    files: ["**/package.json"],
    languageOptions: {
      parser: jsoncParser,
    },
    rules: {
      "@nx/dependency-checks": [
        "error",
        {
          buildTargets: ["build"],
          checkMissingDependencies: true,
          checkObsoleteDependencies: true,
          checkVersionMismatches: true,
          ignoredDependencies: [
            // Loaded through a computed dynamic-import specifier the static
            // graph cannot see (the registry-access credential-store keychain tier).
            "@napi-rs/keyring",
            // CycloneDX Serialize loads its optional XML peer while the CLI bundles the JSON serializer.
            // Keep this runtime peer until the library offers a JSON-only exported entry.
            "xmlbuilder2",
          ],
          // Test-support modules are excluded from every package's build; what
          // they import is a devDependency, not a published one.
          ignoredFiles: [
            "{projectRoot}/src/**/test-support/**/*.ts",
            "{projectRoot}/src/**/*.gallery.ts",
            "{projectRoot}/src/**/test-helpers.ts",
          ],
        },
      ],
    },
  },
  {
    files: ["{apps,packages,tools}/**/src/**/*.ts", "{apps,packages,tools}/**/src/**/*.tsx"],
    ignores: [
      "**/*.test.ts",
      "**/*.test.tsx",
      "**/*.spec.ts",
      "**/*.spec.tsx",
      "**/src/main.ts",
      "**/src/config.ts",
      "**/src/runtime.ts",
      "**/src/**/test-support/**",
      "**/*.gallery.ts",
      "**/e2e/**",
      "**/*-e2e/**",
      // Vitest host adapters: the reporters run inside the test runner and
      // read its environment, clock, and output streams directly.
      "tools/test-reporting/**",
    ],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message:
            "Use centralized runtime config modules and Effect Config instead of direct process.env reads.",
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "BinaryExpression[left.type='MemberExpression'][left.property.name='hostname'][right.type='Literal'][right.value='localhost']",
          message:
            "Avoid hostname-based policy checks. Use explicit config flags or route structure.",
        },
        {
          selector:
            "BinaryExpression[right.type='MemberExpression'][right.property.name='hostname'][left.type='Literal'][left.value='localhost']",
          message:
            "Avoid hostname-based policy checks. Use explicit config flags or route structure.",
        },
      ],
    },
  },
  {
    // Production machine-output, streaming, and prompt boundaries.
    //
    // These are dedicated rule keys rather than `no-restricted-syntax` entries
    // on purpose: flat config replaces a rule's options wholesale, so any later
    // block matching the same files silently drops earlier selectors. The
    // previous `no-restricted-syntax` form of these restrictions was inert for
    // exactly that reason. Distinct keys compose with the blocks below.
    //
    // Scope is the production source selection: project sources only, excluding
    // tests, generated clients, and the e2e/test-support packages that observe
    // published artifacts rather than owning production literals.
    files: ["{apps,packages,tools}/**/src/**/*.ts", "{apps,packages,tools}/**/src/**/*.tsx"],
    ignores: [
      "**/*.test.ts",
      "**/*.test.tsx",
      "**/*.spec.ts",
      "**/*.spec.tsx",
      "**/__generated__/**",
      "apps/cli-e2e/**",
      "tools/e2e-utils/**",
      // Vitest host adapters: the reporters run inside the test runner and
      // read its environment, clock, and output streams directly.
      "tools/test-reporting/**",
    ],
    plugins: {
      "axm-policy": axmPolicyPlugin,
    },
    rules: {
      "axm-policy/no-direct-process-output": "error",
      "axm-policy/no-result-stream": "error",
      "axm-policy/no-effect-prompt": "error",
      "axm-policy/no-terminal-read-input": "error",
    },
  },
  {
    // One scoped acquisition owns every question and wait input queue.
    files: ["apps/cli/src/screen/interaction.ts"],
    rules: {
      "axm-policy/no-terminal-read-input": "off",
    },
  },
  {
    // A command may return a nonzero process outcome or a typed failure.
    // Screen's duplicate-output guard is a true invariant outside this scope.
    files: ["apps/cli/src/root/**/*.ts", "apps/cli/src/cli-runtime/**/*.ts"],
    ignores: ["**/*.test.ts", "**/*.spec.ts", "**/*.gallery.ts", "**/test-support/**"],
    plugins: {
      "axm-policy": axmPolicyPlugin,
    },
    rules: {
      "axm-policy/no-command-defect-exit": "error",
    },
  },
  {
    // `Screen` is the sole writer after runtime startup
    // (docs/architecture/commands/output.md); streams.ts is its process
    // adapter and owns the process stream handles.
    files: ["apps/cli/src/screen/streams.ts"],
    rules: {
      "axm-policy/no-direct-process-output": "off",
    },
  },
  {
    // Timestamp backstop: production code reads the clock through
    // DateTime.now / Clock and holds DateTime.Utc; ambient Date construction
    // belongs only at sanctioned edges (listed in ignores) and tests.
    files: ["{apps,packages}/**/src/**/*.ts"],
    ignores: [
      "**/*.test.ts",
      "**/*.spec.ts",
      "apps/cli-e2e/**",
      "apps/cli/src/test-support/**",
      "apps/cli/src/**/*.gallery.ts",
      // deterministic archive mtime constant, not a clock read
      "packages/core/workspace-features/src/publishing/archive.ts",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "BinaryExpression[left.type='MemberExpression'][left.property.name='hostname'][right.type='Literal'][right.value='localhost']",
          message:
            "Avoid hostname-based policy checks. Use explicit config flags or route structure.",
        },
        {
          selector:
            "BinaryExpression[right.type='MemberExpression'][right.property.name='hostname'][left.type='Literal'][left.value='localhost']",
          message:
            "Avoid hostname-based policy checks. Use explicit config flags or route structure.",
        },
        {
          selector: "NewExpression[callee.name='Date']",
          message:
            "Use DateTime.now (Effect clock) or DateTime.makeUnsafe at a driver edge instead of ambient Date construction.",
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: "Use DateTime.now or Clock.currentTimeMillis instead of Date.now().",
        },
        {
          selector:
            "CallExpression[callee.object.name='DateTime'][callee.property.name='nowUnsafe']",
          message: "Use DateTime.now or Clock.currentTimeMillis from the active Effect clock.",
        },
      ],
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.cts", "**/*.mts"],
    plugins: {
      "@effect": effectEslint,
    },
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@effect/no-import-from-barrel-package": [
        "error",
        {
          packageNames: ["effect", "@effect/platform", "@effect/platform-node"],
        },
      ],
    },
  },
  {
    // Effect production invariants are global. A justified defect conversion
    // or module-lifetime singleton must carry its rationale at the exact site.
    files: ["{apps,packages,tools}/**/src/**/*.ts", "{apps,packages,tools}/**/src/**/*.tsx"],
    ignores: [
      "**/*.test.ts",
      "**/*.spec.ts",
      "**/src/**/test-support/**",
      "**/*.gallery.ts",
      "**/src/**/test-helpers.ts",
      // Vitest host adapters: the reporters run inside the test runner and
      // read its environment, clock, and output streams directly.
      "tools/test-reporting/**",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "BinaryExpression[left.type='MemberExpression'][left.property.name='hostname'][right.type='Literal'][right.value='localhost']",
          message:
            "Avoid hostname-based policy checks. Use explicit config flags or route structure.",
        },
        {
          selector:
            "BinaryExpression[right.type='MemberExpression'][right.property.name='hostname'][left.type='Literal'][left.value='localhost']",
          message:
            "Avoid hostname-based policy checks. Use explicit config flags or route structure.",
        },
        {
          selector: "NewExpression[callee.name='Date']",
          message:
            "Use DateTime.now (Effect clock) or DateTime.makeUnsafe at a driver edge instead of ambient Date construction.",
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: "Use DateTime.now or Clock.currentTimeMillis instead of Date.now().",
        },
        {
          selector:
            "CallExpression[callee.object.name='DateTime'][callee.property.name='nowUnsafe']",
          message: "Use DateTime.now or Clock.currentTimeMillis from the active Effect clock.",
        },
        {
          selector: "MemberExpression[object.name='Effect'][property.name='orDie']",
          message:
            "Preserve expected failures in the Effect error channel and translate them at the owning boundary.",
        },
        {
          selector: "MemberExpression[object.name='Layer'][property.name='orDie']",
          message:
            "Preserve expected layer failures unless the site documents why failure violates an invariant.",
        },
        {
          selector:
            "Program > VariableDeclaration > VariableDeclarator > NewExpression[callee.name='Map']",
          message:
            "Module-global Maps need an explicit owner, bounded lifetime, and release or eviction story.",
        },
        {
          selector:
            "CallExpression[callee.object.name='Effect'][callee.property.name='sync'] ThrowStatement",
          message:
            "Effect.sync turns thrown exceptions into defects. Use Effect.try and map the expected failure.",
        },
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.object.name='Effect'][callee.property.name=/^run(?:Sync|Promise|Fork)/]",
          message:
            "Keep Effect execution at the sanctioned process entry adapters; preserve requirements in R elsewhere.",
        },
      ],
    },
  },
  {
    files: ["{apps,packages,tools}/**/src/**/*.ts", "{apps,packages,tools}/**/src/**/*.tsx"],
    // The composition roots, test support, and the named feature fixtures are
    // the bounded non-test exceptions.
    ignores: [
      "apps/cli/src/runtime.ts",
      // Owned package and slice composition roots select the Layers they compose.
      "packages/**/src/**/live.ts",
      // Test support excluded from every library build and the published files:
      // it drives use cases from tests and specifications over the real
      // services or the deterministic ports its dependencies publish.
      "**/src/**/test-support/**",
      "**/*.gallery.ts",
      "**/src/**/test-helpers.ts",
      "**/__tests__/**",
      ...featureLiveFixtures,
      "**/*.test.ts",
      "**/*.spec.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "effect/http/FetchHttpClient",
              message:
                "Provide the Fetch HTTP client once in apps/cli/src/runtime.ts so transport policy is applied uniformly.",
            },
          ],
          patterns: [
            {
              group: ["@agentxm/*/live", ...workspaceTierSubpaths("live")],
              message:
                "Concrete environment-backed Layers compose in application or package composition roots; feature logic keeps service requirements in its Effect environment.",
            },
            {
              group: ["@agentxm/*/testing", ...workspaceTierSubpaths("testing")],
              message:
                "Deterministic in-memory ports serve tests and specifications; production source composes real services.",
            },
            {
              group: [
                "@agentxm/*/src/*",
                "@agentxm/*/dist/*",
                ...workspaceTierSubpaths("src/*"),
                ...workspaceTierSubpaths("dist/*"),
                "axm.sh/src/*",
                "axm.sh/dist/*",
              ],
              message:
                "Deep imports bypass the provider's declared public API; export the symbol intentionally or move the responsibility to the right package.",
            },
          ],
        },
      ],
    },
  },
  {
    // A package's own `./testing` entry point is test-support, not production
    // source: it may compose the deterministic ports its dependencies publish
    // under the same entry point. Everything else the rule above bans stays
    // banned here — a testing module still may not compose a `./live` layer or
    // reach past a package's public API, unless it is a named feature fixture.
    files: [
      "{apps,packages,tools}/**/src/testing.ts",
      "{apps,packages,tools}/**/src/testing/**/*.ts",
      "packages/**/src/**/testing.ts",
    ],
    ignores: featureLiveFixtures,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "effect/http/FetchHttpClient",
              message:
                "Provide the Fetch HTTP client once in apps/cli/src/runtime.ts so transport policy is applied uniformly.",
            },
          ],
          patterns: [
            {
              group: ["@agentxm/*/live", ...workspaceTierSubpaths("live")],
              message:
                "Concrete environment-backed Layers compose in application or package composition roots; feature logic keeps service requirements in its Effect environment.",
            },
            {
              group: [
                "@agentxm/*/src/*",
                "@agentxm/*/dist/*",
                ...workspaceTierSubpaths("src/*"),
                ...workspaceTierSubpaths("dist/*"),
                "axm.sh/src/*",
                "axm.sh/dist/*",
              ],
              message:
                "Deep imports bypass the provider's declared public API; export the symbol intentionally or move the responsibility to the right package.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["{apps,packages}/**/src/**/*.{ts,tsx}"],
    ignores: [
      ...testPurposeFiles,
      "**/testing.ts",
      "**/testing/**",
      "packages/core/workspace-kernel/src/settlement/**",
      "packages/core/workspace-kernel/src/workspace-state/live.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/transaction.ts",
      "packages/core/workspace-kernel/src/planning/plan/resolve-plan.ts",
      // Bootstrap can run before there is a workspace graph; external publication
      // supplies an isolated admission directory for the candidate resolver.
      "packages/core/workspace-features/src/configuration/setup/setup-workspace.ts",
      "packages/core/workspace-features/src/publishing/publish/use-case.ts",
    ],
    plugins: { "axm-policy": axmPolicyPlugin },
    rules: {
      "axm-policy/settlement-authority": [
        "error",
        {
          patterns: [
            {
              regex: "(?:^@agentxm/workspace-kernel/settlement$|/settlement/(?:index|scope)\\.js$)",
              importNames: [
                "WorkspaceTransactionScope",
                "WorkspaceTransactionScopes",
                "acquireWorkspaceTransition",
              ],
              allowTypeImports: true,
              message:
                "Run workspace changes through runWorkspaceTransaction or the candidate resolver.",
            },
          ],
        },
      ],
    },
  },
  observationOwnerPolicy(
    "observation-authority",
    ["verifyWorkspaceRead", "withLiveWorkspaceObservations"],
    [
      "packages/core/workspace-kernel/src/workspace-state/index.ts",
      "packages/core/workspace-kernel/src/planning/plan/{prepare-candidate,resolve-plan,configured-agent-outcomes}.ts",
      "packages/core/workspace-kernel/src/reconciliation/rendered-file-cleanup.ts",
      "packages/core/workspace-kernel/src/projection/instructions/reconciliation.ts",
      "packages/core/workspace-features/src/authoring/hooks/{export-hook,test-hook}.ts",
      "packages/core/workspace-features/src/configuration/setup/setup-workspace.ts",
      "packages/core/workspace-features/src/sync/sync-workspace.ts",
      "packages/core/workspace-features/src/lifecycle/install/install-extensions.ts",
    ],
  ),
  {
    files: [
      "{apps/cli,packages/core/workspace-features,packages/core/extension-kinds}/src/**/*.{ts,tsx}",
    ],
    ignores: [
      ...testPurposeFiles,
      "**/src/**/test-helpers.ts",
      "**/__fixtures__/**",
      "**/__tests__/**",
      "**/*.type-test.ts",
      "**/testing/**",
    ],
    plugins: { "axm-policy": axmPolicyPlugin },
    rules: {
      "axm-policy/observation-model": [
        "error",
        {
          patterns: [
            {
              regex:
                "(?:^@agentxm/workspace-kernel/workspace-state$|/workspace-state(?:/index|/observed/service)\\.js$)",
              importNames: ["makeWorkspaceReadModel", "WorkspaceReadModelConfig"],
              allowTypeImports: true,
              message: "Use the selected workspace readers for this query or preparation.",
            },
          ],
        },
      ],
    },
  },
  observationOwnerPolicy(
    "observation-prerequisite",
    ["makeWorkspaceObservationPrerequisite"],
    [
      "packages/core/workspace-kernel/src/workspace-state/index.ts",
      "packages/core/workspace-kernel/src/projection/instructions/instructions.ts",
    ],
  ),
  observationOwnerPolicy(
    "admitted-file-authority",
    ["admittedFileContent", "makeTransactionObservationTable", "selectedFileTextMatches"],
    [
      "packages/core/workspace-kernel/src/locations/{index,admitted-file,container-receipts,workspace-markers}.ts",
      "packages/core/workspace-kernel/src/settlement/{context,path-state}.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/{transaction,transaction-file-reads}.ts",
    ],
  ),
  observationOwnerPolicy(
    "native-root-selection",
    ["NativeRootCaptureTiming", "prepareNativeAuthorityRoots", "selectedWorkspaceNativeRoots"],
    [
      "apps/cli/src/runtime.ts",
      "packages/core/workspace-kernel/src/locations/{index,live,native-authority-roots}.ts",
      "packages/core/workspace-kernel/src/settlement/{index,scope,live,receipt-store}.ts",
      "packages/core/workspace-kernel/src/projection/native-insertion-receipts.ts",
    ],
  ),
  observationOwnerPolicy(
    "published-package-selection",
    ["selectPublishedPackage", "withPublishedPackageReads", "readPublishedPackageDirectory"],
    [
      "packages/core/workspace-kernel/src/workspace-state/index.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/observation-read-view.ts",
      "packages/core/workspace-kernel/src/materialization/acquire-canonical.ts",
      "packages/core/workspace-kernel/src/reconciliation/extensions/operations.ts",
    ],
  ),
  observationOwnerPolicy(
    "workspace-transition-documents",
    ["withHeldWorkspaceDocuments"],
    [
      "packages/core/workspace-kernel/src/locations/index.ts",
      "packages/core/workspace-kernel/src/planning/plan/resolve-plan.ts",
    ],
  ),
  observationOwnerPolicy(
    "directory-read-lifetime",
    ["withWorkspaceDirectoryReads"],
    [
      "packages/core/workspace-kernel/src/locations/index.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/read-view.ts",
    ],
  ),
  observationOwnerPolicy(
    "transaction-observation-lifetime",
    ["withTransactionObservations"],
    [
      "packages/core/workspace-kernel/src/locations/index.ts",
      "packages/core/workspace-kernel/src/settlement/live.ts",
    ],
  ),
  observationOwnerPolicy(
    "observation-bootstrap",
    [
      "makeInitializedDocuments",
      "initializedDocuments",
      "initializedSettings",
      "ReadableFileVersions",
      "ReadableFileVersionsLive",
    ],
    [
      "apps/cli/src/runtime.ts",
      "packages/core/workspace-kernel/src/locations/{index,live,admitted-file,directory-listings,selected-directory-links,workspace-markers}.ts",
      "packages/core/workspace-kernel/src/workspace-state/live.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/{location,read-view,verified-file-reads}.ts",
    ],
  ),
  observationOwnerPolicy(
    "preparation-resource",
    ["makePreparationResource", "withPreparationResources"],
    [
      "apps/cli/src/operation-lifecycle.ts",
      "packages/core/workspace-kernel/src/workspace-state/index.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/read-view.ts",
      "packages/core/workspace-kernel/src/sources/providers/http.ts",
      "packages/core/workspace-kernel/src/sources/providers/registry/prepared-package.ts",
    ],
  ),
  observationOwnerPolicy(
    "observation-storage",
    ["makeReadCellTable"],
    [
      "packages/core/workspace-kernel/src/operations/index.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/{desired-state-reader,observation-read-view,read-view,verified-file-reads}.ts",
      "packages/core/workspace-kernel/src/agent-adapters/native-config-syntax.ts",
      "packages/core/workspace-kernel/src/projection/instructions/instructions.ts",
    ],
  ),
  observationOwnerPolicy(
    "content-confirmation",
    ["withContentRequest", "makeContentEvidence", "makeVerifiedFileReader"],
    [
      "packages/core/workspace-kernel/src/workspace-state/workspace/{observation-read-view,read-view,verified-file-reads}.ts",
    ],
  ),
  observationOwnerPolicy(
    "independent-source-read",
    ["readWorkspaceSourceBytes"],
    [
      "packages/core/workspace-kernel/src/workspace-state/index.ts",
      "packages/core/workspace-features/src/knowledge-query/knowledge-capture.ts",
    ],
  ),
  observationOwnerPolicy(
    "phase-lifetime",
    [
      "independentWorkspaceReads",
      "CurrentObservationScope",
      "LiveWorkspaceValues",
      "CurrentWorkspaceReadPhase",
      "CurrentContentRequest",
      "CurrentContentSyntax",
    ],
    [
      "packages/core/extension-content/src/{index,content/frontmatter,content/syntax}.ts",
      "packages/core/workspace-kernel/src/operations/index.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/{read-view,transaction,transaction-file-reads,test-stubs,observation-read-view}.ts",
    ],
  ),
  {
    // Closure settlement is transition planning's alone: every plan unit is
    // one semantic closure that operations settles or rolls back at its
    // boundary. Other packages register writes through protectWorkspacePath
    // and run transactions; they never settle closures themselves.
    files: ["{apps,packages,tools}/**/*.ts"],
    ignores: [
      "packages/core/workspace-kernel/src/planning/**",
      "packages/core/workspace-kernel/src/settlement/**",
    ],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@agentxm/workspace-kernel/settlement",
              importNames: [
                "withWorkspaceClosure",
                "settleWorkspaceClosure",
                "rollbackWorkspaceClosure",
                "pendingClosureRestorations",
              ],
              message:
                "The closure API is consumed by @agentxm/workspace-kernel/planning only; register writes with protectWorkspacePath and run transactions with runWorkspaceTransaction.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["apps/cli/src/root/**/*.ts"],
    ignores: testPurposeFiles,
    rules: { "axm-policy/no-terminal-control-literals": "error" },
  },
  {
    // The painter owns vertical spacing (docs/architecture/commands/terminal-design.md):
    // views build semantic documents and never space result blocks themselves.
    files: ["apps/cli/src/**/*.ts"],
    ignores: testPurposeFiles,
    plugins: {
      "axm-policy": axmPolicyPlugin,
    },
    rules: { "axm-policy/no-layout-blank": "error" },
  },
  {
    // Facts beside a claim are summary parts the painter joins; only the
    // glyph sets spell the separator.
    files: ["apps/cli/src/**/*.ts"],
    ignores: [
      ...testPurposeFiles,
      "apps/cli/src/screen/glyphs.ts",
      "apps/cli/src/__generated__/**",
    ],
    plugins: {
      "axm-policy": axmPolicyPlugin,
    },
    rules: { "axm-policy/no-spelled-separator": "error" },
  },
  {
    files: cliHandlerBoundaryExceptions,
    ignores: testPurposeFiles,
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            ...cliTerminalImportPatterns,
            {
              group: ["@agentxm/workspace-kernel/settlement"],
              importNames: [
                "withWorkspaceClosure",
                "settleWorkspaceClosure",
                "rollbackWorkspaceClosure",
                "pendingClosureRestorations",
              ],
              message: "Closure settlement belongs to transition planning.",
            },
          ],
        },
      ],
    },
  },
  {
    // CLI handler boundary: handlers parse, call feature and capability
    // application APIs, and render. They do not construct plans, touch
    // workspace writers, or reach integrations directly; the composition root
    // (apps/cli/src/runtime.ts), the runtime envelope
    // (apps/cli/src/cli-runtime/**) and the operation-lifecycle envelope
    // (apps/cli/src/operation-lifecycle.ts) sit outside this rule because
    // none of them lives under src/root. Contract *types* stay importable for
    // rendering.
    files: ["apps/cli/src/root/**/*.ts"],
    ignores: [...cliHandlerBoundaryExceptions, ...testPurposeFiles],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@agentxm/workspace-kernel/workspace-state",
              importNames: ["SettingsWriter", "AcceptedResolutionWriter", "DesiredStateWriter"],
              allowTypeImports: true,
              message:
                "Handlers do not write workspace state; call the owning feature or capability application API.",
            },
            {
              name: "@agentxm/workspace-kernel/operations",
              importNames: ["Plan", "PlannedJobStep"],
              allowTypeImports: true,
              message:
                "Handlers do not construct or execute plans; call Feature.prepare and Feature.previewOrApply.",
            },
            {
              name: "@agentxm/workspace-kernel/planning",
              importNames: ["prepareExecutionCandidate"],
              allowTypeImports: true,
              message:
                "Handlers do not construct or execute plans; call Feature.prepare and Feature.previewOrApply.",
            },
          ],
          patterns: [
            ...cliTerminalImportPatterns,
            {
              group: [
                "@agentxm/workspace-kernel/settlement",
                "@agentxm/workspace-kernel/settlement/*",
                "@agentxm/workspace-kernel/sources",
                "@agentxm/workspace-kernel/sources/*",
                "@agentxm/registry-client",
                "@agentxm/registry-client/*",
              ],
              allowTypeImports: true,
              message:
                "Handlers reach transactions, sources, and the Registry only through feature and capability application APIs.",
            },
          ],
        },
      ],
    },
  },
  {
    // Every retained unbounded literal needs a site-specific rationale for its
    // fixed catalog or fixed-arity join; new literals require the same review.
    files: ["{apps,packages,tools}/**/src/**/*.ts", "{apps,packages,tools}/**/src/**/*.tsx"],
    ignores: testPurposeFiles,
    plugins: {
      "axm-policy": axmPolicyPlugin,
    },
    rules: {
      "axm-policy/no-unbounded-io": "error",
    },
  },
  {
    // Effect's Predicate.isObject and Predicate.isReadonlyObject are the
    // non-null, non-array object guard; production code does not restate them.
    files: ["{apps,packages,tools}/**/src/**/*.ts", "{apps,packages,tools}/**/src/**/*.tsx"],
    ignores: [...testPurposeFiles, "apps/cli-e2e/**", "tools/e2e-utils/**"],
    plugins: {
      "axm-policy": axmPolicyPlugin,
    },
    rules: {
      "axm-policy/no-hand-written-object-guard": "error",
    },
  },
  {
    files: [
      "**/*.test.ts",
      "**/*.test.tsx",
      "**/*.test.cts",
      "**/*.test.mts",
      "**/*.spec.ts",
      "**/*.spec.tsx",
      "**/*.spec.cts",
      "**/*.spec.mts",
    ],
    rules: {
      "@typescript-eslint/consistent-type-assertions": "off",
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.object.name='Effect'][callee.property.name=/^run(?:Sync|Promise|Fork|Callback)/]",
          message:
            "Use @effect/vitest and return the Effect from it.effect/it.live instead of creating a nested test runtime.",
        },
      ],
    },
  },
  // Config files are not part of any tsconfig project — disable type-aware linting
  {
    files: ["**/vitest*.config.ts"],
    languageOptions: {
      parserOptions: {
        projectService: false,
      },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "off",
    },
  },
  {
    files: ["**/*.js", "**/*.jsx", "**/*.cjs", "**/*.mjs"],
    rules: {},
  },
  ...capabilityBoundaries({
    rootPath: import.meta.dirname,
    elements: capabilityElements,
    files: capabilitySourceFiles,
    roleDescriptors: capabilityFileDescriptors,
    additionalAllows: capabilityAllows,
    policyExternalModules,
    resolverConditions: sourceResolverConditions,
  }),
  ...sliceBoundaries(import.meta.dirname, { ignores: capabilitySourceFiles }),
];
