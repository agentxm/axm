import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { afterAll, onTestFinished } from "vitest";

import {
  createBinaryRunner,
  createCliRunner,
  createTempDir,
  type RunCliOptions,
  type TempDirContext,
} from "@agentxm/e2e-utils";
import { cliArtifact } from "./cli-artifact.js";
import { withWireContracts } from "./test-support/wire-contracts.js";

const runCliArtifact = withWireContracts(
  cliArtifact.runtime === "binary"
    ? createBinaryRunner(cliArtifact.path)
    : createCliRunner(cliArtifact.path),
  cliArtifact.path,
);

// Suite setup and commands use the same home, including calls made from beforeAll.
let isolatedUserHome: TempDirContext | undefined;
afterAll(() => {
  isolatedUserHome?.cleanup();
  isolatedUserHome = undefined;
});

export const runCli = (args: ReadonlyArray<string>, options: RunCliOptions = {}) => {
  isolatedUserHome ??= createTempDir();
  return runCliArtifact(args, {
    ...options,
    env: {
      HOME: isolatedUserHome.path,
      AXM_USER_HOME: isolatedUserHome.path,
      ...options.env,
    },
  });
};

/** Select a controlled Registry through the same durable settings contract as production. */
export const writeDefaultRegistrySettings = (settingsPath: string, location: string): void => {
  const existing: unknown = fs.existsSync(settingsPath)
    ? JSON.parse(fs.readFileSync(settingsPath, "utf8"))
    : {};
  const settings =
    typeof existing === "object" && existing !== null && !Array.isArray(existing) ? existing : {};
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  fs.writeFileSync(
    settingsPath,
    `${JSON.stringify({
      ...settings,
      defaultRegistry: "test",
      sources: [{ name: "test", type: "registry", location }],
    })}\n`,
  );
};

export const writeUserDefaultRegistry = (home: string, location: string): void =>
  writeDefaultRegistrySettings(path.join(home, ".axm", "workspace", "axm.json"), location);

const FIXTURES_PATH = fileURLToPath(new URL("./fixtures/", import.meta.url));
const skillsRepoFixtureSource = path.join(FIXTURES_PATH, "skills-repo");

const temporarySkillsDirectory = () => {
  const directory = createTempDir("axm-skills-repo-");
  onTestFinished(directory.cleanup);
  return directory.path;
};

/** Each install gets a writable source, either in its own workspace or beside it. */
export const copySkillsRepoFixture = (destination = temporarySkillsDirectory()) => {
  fs.cpSync(skillsRepoFixtureSource, destination, { recursive: true });
  return destination;
};

/** Compare workspace-relative meaning while retaining every reported field. */
export const normalizeWorkspacePaths = (value: unknown, workspacePath: string): unknown => {
  if (typeof value === "string") {
    return value === workspacePath
      ? "."
      : value.startsWith(`${workspacePath}/`) || value.startsWith(`${workspacePath}\\`)
        ? value.slice(workspacePath.length + 1)
        : value;
  }
  if (Array.isArray(value)) {
    return value.map((entry: unknown) => normalizeWorkspacePaths(entry, workspacePath));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        normalizeWorkspacePaths(entry, workspacePath),
      ]),
    );
  }
  return value;
};

const jsonObject = Schema.Record(Schema.String, Schema.Unknown);
const parseLine = Schema.decodeUnknownOption(Schema.fromJsonString(jsonObject));

/** Root and typed commands differ in start label and timing. Keep every event in order. */
export const comparableStderr = (stderr: string) =>
  stderr.split("\n").map((line) => {
    const message = parseLine(line);
    if (Option.isNone(message)) return line;
    const event = message.value["event"];
    if (message.value["type"] !== "progress" || !Schema.is(jsonObject)(event)) return line;
    const fields = Object.entries(event).filter(
      ([key]) => key !== "atMs" && !(key === "name" && event["_tag"] === "OperationStarted"),
    );
    return { ...message.value, event: Object.fromEntries(fields) };
  });
