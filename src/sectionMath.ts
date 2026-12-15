/**
 * Section-sign math delimiters for ordinary Markdown notes.
 *
 *   §inline LaTeX§       inline math, closing on the same line
 *   §§display LaTeX §§   display math, may span lines
 *
 * A backslash escapes a section sign. As with `$`, a lone sign in prose pairs
 * with the next one, so write `\§` for a literal sign; unpaired delimiters stay
 * literal text. Code blocks are filtered by the callers, which have editor and
 * Markdown context.
 */
export interface SectionMathRange {
  from: number;
  to: number;
  source: string;
  display: boolean;
}

/** Index of the next `§§` that is not escaped with a backslash. */
export function findDisplayDelimiter(text: string, from = 0): number {
  let start = from;
  for (;;) {
    const found = text.indexOf("§§", start);
    if (found === -1) return -1;
    if (!isEscaped(text, found)) return found;
    start = found + 2;
  }
}

function isEscaped(text: string, index: number): boolean {
  let backslashes = 0;
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === "\\"; cursor -= 1) backslashes += 1;
  return backslashes % 2 === 1;
}

/** Index of the `§` that closes an inline formula, or -1. */
function findInlineCloser(text: string, from: number): number {
  const newline = text.indexOf("\n", from);
  const limit = newline === -1 ? text.length : newline;

  for (let index = from; index < limit; index += 1) {
    if (text[index] === "\\") {
      index += 1; // An escaped character, including \§, is not a delimiter.
      continue;
    }
    if (text[index] !== "§") continue;
    // The first sign of a §§ pair opens display math instead of closing this.
    return text[index + 1] === "§" ? -1 : index;
  }
  return -1;
}

/** Find every complete §…§ / §§…§§ range in `text`. */
export function findSectionMath(text: string): SectionMathRange[] {
  const ranges: SectionMathRange[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    let from = text.indexOf("§", cursor);
    while (from !== -1 && isEscaped(text, from)) from = text.indexOf("§", from + 1);
    if (from === -1) break;

    const display = text[from + 1] === "§";
    const contentStart = from + (display ? 2 : 1);
    const contentEnd = display ? findDisplayDelimiter(text, contentStart) : findInlineCloser(text, contentStart);

    // An unmatched opener is literal text. Resume just after it so valid math
    // later in the note is still found.
    if (contentEnd === -1) {
      cursor = contentStart;
      continue;
    }

    const source = text.slice(contentStart, contentEnd).trim();
    const to = contentEnd + (display ? 2 : 1);
    if (source) ranges.push({ from, to, source, display });
    cursor = to;
  }

  return ranges;
}

/** The display range when `text` is exactly one §§…§§ block, ignoring outer whitespace. */
export function findSoleDisplayBlock(text: string): SectionMathRange | null {
  const ranges = findSectionMath(text);
  if (ranges.length !== 1) return null;

  const range = ranges[0];
  if (!range.display) return null;
  if (text.slice(0, range.from).trim() !== "" || text.slice(range.to).trim() !== "") return null;
  return range;
}

/**
 * The source of the 0-based, inclusive line range `start`–`end` in a whole
 * note. Obsidian's section information carries the whole note text and the
 * section bounds separately, not the section text alone.
 */
export function sectionSourceAt(text: string, start: number, end: number): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  return lines.slice(Math.max(0, start), Math.max(0, end) + 1).join("\n");
}

/** The LaTeX between a range's delimiters, read from `text`. */
export function sectionMathSource(text: string, range: SectionMathRange): string {
  const edge = range.display ? 2 : 1;
  return text.slice(range.from + edge, range.to - edge).trim();
}

/** The literal form, used when MathJax cannot render a range. */
export function sectionMathLiteral(source: string, display: boolean): string {
  return display ? `§§${source}§§` : `§${source}§`;
}

/** Blank out section-sign math, keeping every offset and line break. */
export function maskSectionMath(text: string): string {
  const ranges = findSectionMath(text);
  if (!ranges.length) return text;

  const characters = text.split("");
  for (const range of ranges) {
    for (let index = range.from; index < range.to; index += 1) {
      if (characters[index] !== "\n") characters[index] = " ";
    }
  }
  return characters.join("");
}

/** Replace every complete section-sign math range, leaving everything else intact. */
export function replaceSectionMath(
  text: string,
  convert: (range: SectionMathRange) => string
): string {
  const ranges = findSectionMath(text);
  if (!ranges.length) return text;

  let output = "";
  let cursor = 0;
  for (const range of ranges) {
    output += text.slice(cursor, range.from);
    output += convert(range);
    cursor = range.to;
  }
  return output + text.slice(cursor);
}
