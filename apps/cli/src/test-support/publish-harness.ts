/** Workspace-authored publication fixtures shared by CLI tests. */
import * as fs from "node:fs";
import * as path from "node:path";

export interface AuthoredSkillFixture {
  readonly name: string;
  readonly version?: string;
  readonly description?: string;
  /** Omit `src/SKILL.md` so the fixed publication gate rejects the skill. */
  readonly withSkillMd?: boolean;
  readonly publishExclude?: ReadonlyArray<string>;
}

/**
 * Writes a workspace-authored skill under `<workspaceRoot>/skills/<name>`.
 * Pair with `settings: { skills: { [name]: "workspace" } }` on
 * `makeSpecWorkspace` so the workspace declares authorship of it.
 */
export const writeAuthoredSkill = (workspaceRoot: string, fixture: AuthoredSkillFixture): void => {
  const skillDir = path.join(workspaceRoot, "skills", fixture.name);
  fs.mkdirSync(path.join(skillDir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(skillDir, "skill.json"),
    JSON.stringify({
      owner: "@acme",
      type: "skill",
      name: fixture.name,
      version: fixture.version ?? "1.0.0",
      ...(fixture.publishExclude === undefined
        ? {}
        : { publish: { exclude: fixture.publishExclude } }),
    }),
  );
  if (fixture.withSkillMd !== false) {
    const description = fixture.description ?? `The ${fixture.name} skill.`;
    fs.writeFileSync(
      path.join(skillDir, "src", "SKILL.md"),
      `---\nname: ${fixture.name}\ndescription: ${description}\n---\n\n# ${fixture.name}\n\n${description}\n`,
    );
  }
};
