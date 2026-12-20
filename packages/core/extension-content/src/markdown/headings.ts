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

/** An opening run of one to six `#` that ends the line or meets a space or tab. */
const ATX_OPENING = /^ {0,3}(#{1,6})(?=[ \t]|$)/u;

/** Line terminators that splitting on `\n` leaves inside a line, which keep it from being an ATX heading. */
const LINE_TERMINATOR = /[\r\u2028\u2029]/u;

const SPACE = 0x20;
const TAB = 0x09;
const HASH = 0x23;

const isSpaceOrTab = (text: string, index: number): boolean => {
  const code = text.charCodeAt(index);
  return code === SPACE || code === TAB;
};

/**
 * The level and text of an ATX heading line, or undefined when the line is
 * not one. The text drops the surrounding spaces and tabs and a closing `#`
 * sequence that stands alone or follows a space or tab.
 *
 * Index scans find each boundary in one pass: a regular expression with a
 * lazy or repeated whitespace run before an anchored end retries that run
 * from every start position, which makes a long run of spaces quadratic.
 */
const atxHeading = (
  text: string,
): { readonly level: number; readonly text: string } | undefined => {
  const opening = ATX_OPENING.exec(text);
  const marker = opening?.[1];
  if (opening === null || marker === undefined) return undefined;
  if (LINE_TERMINATOR.test(text)) return undefined;
  let start = opening[0].length;
  let end = text.length;
  while (start < end && isSpaceOrTab(text, start)) start += 1;
  while (end > start && isSpaceOrTab(text, end - 1)) end -= 1;
  let closing = end;
  while (closing > start && text.charCodeAt(closing - 1) === HASH) closing -= 1;
  if (closing < end && (closing === start || isSpaceOrTab(text, closing - 1))) end = closing;
  return { level: marker.length, text: text.slice(start, end).trim() };
};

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
    const atx = atxHeading(text);
    if (atx !== undefined) {
      push(atx.level, atx.text, line);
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
