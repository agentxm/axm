/**
 * The one CommonMark-aware heading scanner the package's Markdown readers
 * share, so Knowledge inspection and changelog parsing agree on what a
 * heading is.
 */

export interface MarkdownHeading {
  readonly level: number;
  readonly text: string;
  /** One-based line of the heading's first line within the scanned body. */
  readonly line: number;
}

/**
 * The non-empty ATX and setext headings of a Markdown body in order. Lines in
 * fenced or indented code are not headings, and a setext underline makes the
 * paragraph above it a heading, as CommonMark renders them.
 */
export const markdownHeadings = (body: string): ReadonlyArray<MarkdownHeading> => {
  const headings: MarkdownHeading[] = [];
  let fence: { readonly marker: string; readonly length: number } | undefined;
  let paragraph: { readonly lines: string[]; readonly line: number } | undefined;
  const push = (level: number, text: string, line: number): void => {
    if (text.length > 0) headings.push({ level, text, line });
  };
  body.split(/\r?\n/).forEach((text, index) => {
    const line = index + 1;
    if (fence !== undefined) {
      const closing = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(text)?.[1];
      if (
        closing !== undefined &&
        closing.charAt(0) === fence.marker &&
        closing.length >= fence.length
      ) {
        fence = undefined;
      }
      return;
    }
    const opening = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(text);
    const openingFence = opening?.[1];
    if (
      openingFence !== undefined &&
      !(openingFence.startsWith("`") && (opening?.[2] ?? "").includes("`"))
    ) {
      fence = { marker: openingFence.charAt(0), length: openingFence.length };
      paragraph = undefined;
      return;
    }
    if (paragraph !== undefined) {
      const underline = /^ {0,3}(=+|-+)[ \t]*$/.exec(text)?.[1];
      if (underline !== undefined) {
        push(underline.startsWith("=") ? 1 : 2, paragraph.lines.join(" "), paragraph.line);
        paragraph = undefined;
        return;
      }
    }
    const atx = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/.exec(text);
    const marker = atx?.[1];
    if (marker !== undefined) {
      push(marker.length, (atx?.[2] ?? "").replace(/(?:^|[ \t]+)#+$/, "").trim(), line);
      paragraph = undefined;
      return;
    }
    if (text.trim().length === 0) {
      paragraph = undefined;
      return;
    }
    if (
      /^ {0,3}(?:[*+>-]|\d{1,9}[.)])(?:[ \t]|$)/.test(text) ||
      /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(text) ||
      /^ {0,3}[<|]/.test(text)
    ) {
      paragraph = undefined;
      return;
    }
    if (paragraph !== undefined) {
      paragraph.lines.push(text.trim());
      return;
    }
    if (/^(?: {4}|\t)/.test(text)) return;
    paragraph = { lines: [text.trim()], line };
  });
  return headings;
};
