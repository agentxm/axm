import {
  isInstallableExtensionTypePlural,
  toInstallableExtensionType,
  type InstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import type { Moment, Span, Tone } from "./doc.js";

export type Palette = "ansi" | "dark" | "light";

/** ANSI slots follow the user's terminal theme. RGB inks target a known background. */
const ink = (ansi: number, dark: number, light: number) => {
  const rgb = (value: number) => `\u001b[38;2;${value >> 16};${(value >> 8) & 255};${value & 255}m`;
  return { ansi: `\u001b[${ansi}m`, dark: rgb(dark), light: rgb(light) };
};

export const tones = {
  ok: ink(32, 0x52db9c, 0x187348),
  warn: ink(33, 0xf0b554, 0x895400),
  error: ink(31, 0xff807a, 0xbc302c),
  info: ink(34, 0x79baff, 0x195fa6),
  command: ink(36, 0x55d6ed, 0x00657f),
  dim: ink(2, 0xabb5c0, 0x566271),
  neutral: { ansi: "", dark: "", light: "" },
} satisfies Record<Tone | "command", Record<Palette, string>>;

export const families = {
  skill: { icon: "⚡", ink: ink(32, 0x7eb944, 0x4b7818) },
  subagent: { icon: "🤖", ink: ink(35, 0xc898f9, 0x6f1fa7) },
  knowledge: { icon: "📚", ink: ink(36, 0x2fbcaf, 0x1d7870) },
  "mcp-server": { icon: "🔌", ink: ink(34, 0xc7cefb, 0x5551d8) },
  rule: { icon: "📏", ink: ink(33, 0xd5d240, 0x575610) },
  hook: { icon: "🪝", ink: ink(96, 0x35cce6, 0x145d69) },
  pack: { icon: "📦", ink: ink(95, 0xdf7bce, 0xa72897) },
} satisfies Record<InstallableExtensionType, { icon: string; ink: ReturnType<typeof ink> }>;

const moments = {
  welcome: { icon: "👋" },
  initialized: { icon: "🎉" },
  published: { icon: "🚀" },
  current: { icon: "✨" },
};
export const decorations = { ...families, ...moments };

export const celebration = (icon: Moment, text: string): Span => ({ text, icon, bold: true });

export const extensionLabel = (extension: InstallableExtensionType, text: string): Span => ({
  text,
  extension,
});

export const extensionHeading = (extension: InstallableExtensionType, text: string): Span => ({
  text,
  extension,
  icon: extension,
  bold: true,
});

/** Only a known route in an extension reference earns a colour in a mixed list. */
export const extensionName = (ref: string, mixed?: "auto"): ReadonlyArray<Span> => {
  const split = ref.lastIndexOf("/") + 1;
  if (split === 0) return [{ text: ref }];
  const name = { text: ref.slice(split) };
  const prefix = ref.slice(0, split);
  if (mixed === undefined) return [{ text: prefix, tone: "dim" }, name];
  const owner = ref.startsWith("@") ? ref.slice(0, ref.indexOf("/") + 1) : "";
  const route = prefix.slice(owner.length, -1);
  if (!isInstallableExtensionTypePlural(route)) return [{ text: ref }];
  return [
    ...(owner ? [{ text: owner, tone: "dim" as const }] : []),
    extensionLabel(toInstallableExtensionType(route), route),
    { text: "/", tone: "dim" },
    name,
  ];
};
