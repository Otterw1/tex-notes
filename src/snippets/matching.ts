import { Snippet, SnippetMode } from "./types";
import { MATH_ENVIRONMENT_NAME_SOURCE, MATH_ENVIRONMENT_NAMES } from "../render/environments";

/**
 * The editor context, mapped to the three places a shortcut can live:
 * math (inline/display/LaTeX math environments), text, and code.
 */
export type EditorMode = "text" | "inline" | "block" | "env" | "code";

const COMPLETE_MATH_ENVIRONMENT = new RegExp(
  String.raw`^\\begin\{(${MATH_ENVIRONMENT_NAME_SOURCE})\}[\s\S]*\\end\{\1\}$`
);

const OPEN_MATH_ENVIRONMENT = new RegExp(String.raw`\\begin\{(?:${MATH_ENVIRONMENT_NAME_SOURCE})\}`);

type MathDelimiter = "dollar" | "section" | "paren" | "bracket";

interface MathScanState {
  kind: "inline" | "block" | "env" | null;
  env?: string;
  delimiter?: MathDelimiter;
}

function closeMath(state: MathScanState): void {
  state.kind = null;
  state.env = undefined;
  state.delimiter = undefined;
}

/**
 * Apply one `$`/`§` marker at `index`: a doubled marker opens or closes a
 * display block, a single marker opens or closes inline math. Returns the index
 * to continue scanning from, since a doubled marker consumes both signs.
 */
function scanMathMarker(state: MathScanState, line: string, index: number, delimiter: MathDelimiter): number {
  if (line[index + 1] === (delimiter === "dollar" ? "$" : "§")) {
    if (state.kind === "block" && state.delimiter === delimiter) closeMath(state);
    else if (state.kind === null) {
      state.kind = "block";
      state.delimiter = delimiter;
    }
    return index + 1;
  }

  if (state.kind === "inline" && state.delimiter === delimiter) closeMath(state);
  else if (state.kind === null) {
    state.kind = "inline";
    state.delimiter = delimiter;
  }
  return index;
}

function scanMathLine(line: string, state: MathScanState, closeInlineAtEnd: boolean): void {
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === "\\") {
      const rest = line.slice(i);

      if (rest.startsWith("\\(")) {
        if (state.kind === null) {
          state.kind = "inline";
          state.delimiter = "paren";
        }
        i += 1;
        continue;
      }
      if (rest.startsWith("\\)")) {
        if (state.kind === "inline" && state.delimiter === "paren") closeMath(state);
        i += 1;
        continue;
      }
      if (rest.startsWith("\\[")) {
        if (state.kind === null) {
          state.kind = "block";
          state.delimiter = "bracket";
        }
        i += 1;
        continue;
      }
      if (rest.startsWith("\\]")) {
        if (state.kind === "block" && state.delimiter === "bracket") closeMath(state);
        i += 1;
        continue;
      }

      const begin = /^\\begin\{([A-Za-z*]+)\}/.exec(rest);
      if (begin && state.kind === null) {
        if (MATH_ENVIRONMENT_NAMES.has(begin[1])) {
          state.kind = "env";
          state.env = begin[1];
          state.delimiter = undefined;
        }
        i += begin[0].length - 1;
        continue;
      }

      const end = /^\\end\{([A-Za-z*]+)\}/.exec(rest);
      if (end && state.kind === "env" && state.env === end[1]) {
        closeMath(state);
        i += end[0].length - 1;
        continue;
      }

      // Skip the escaped character (handles \$ and \\).
      i += 1;
      continue;
    }

    if (char === "$" || char === "§") {
      i = scanMathMarker(state, line, i, char === "$" ? "dollar" : "section");
      continue;
    }
  }

  // Inline math never spans a hard line break in Markdown. This must not
  // close a partial line ending at the cursor, because the cursor can be
  // inside an inline formula while typing.
  if (closeInlineAtEnd && state.kind === "inline") closeMath(state);
}

interface InlineCodeScan {
  /** Complete code spans; `to` is exclusive. */
  spans: Array<{ from: number; to: number }>;
  /** Start of an unclosed run, which the editor treats as code to line end. */
  unclosed: number | null;
}

function scanInlineCode(line: string): InlineCodeScan {
  const spans: Array<{ from: number; to: number }> = [];
  let index = 0;

  while (index < line.length) {
    if (line[index] !== "`") {
      index += 1;
      continue;
    }

    let run = 1;
    while (line[index + run] === "`") run += 1;
    const contentStart = index + run;

    let search = contentStart;
    let close = -1;
    while (search < line.length) {
      if (line[search] !== "`") {
        search += 1;
        continue;
      }
      let closeRun = 1;
      while (line[search + closeRun] === "`") closeRun += 1;
      if (closeRun === run) {
        close = search;
        break;
      }
      search += closeRun;
    }

    if (close === -1) return { spans, unclosed: index };
    spans.push({ from: index, to: close + run });
    index = close + run;
  }

  return { spans, unclosed: null };
}

function inlineCodeAt(line: string, offset: number): boolean {
  const { spans, unclosed } = scanInlineCode(line);
  if (unclosed !== null && offset >= unclosed) return true;
  return spans.some((span) => offset >= span.from && offset <= span.to);
}

/** Blank out fenced code blocks, keeping every offset and line break. */
export function maskCodeFences(text: string): string {
  const lines = text.split("\n");
  let fence: "`" | "~" | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (fence) {
      const closes = new RegExp(`^\\s*${fence}{3,}\\s*$`).test(line);
      lines[index] = " ".repeat(line.length);
      if (closes) fence = null;
      continue;
    }

    const opening = /^\s*(`{3,}|~{3,})/.exec(line);
    if (!opening) continue;
    fence = opening[1].startsWith("`") ? "`" : "~";
    lines[index] = " ".repeat(line.length);
  }

  return lines.join("\n");
}

/**
 * Replace inline code with spaces, keeping every offset. An unclosed run, as
 * while it is being typed, reaches the end of its line.
 */
export function maskInlineCode(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const { spans, unclosed } = scanInlineCode(line);
      const regions = unclosed === null ? spans : [...spans, { from: unclosed, to: line.length }];

      let masked = line;
      for (const region of regions) {
        masked = `${masked.slice(0, region.from)}${" ".repeat(region.to - region.from)}${masked.slice(region.to)}`;
      }
      return masked;
    })
    .join("\n");
}

export const INLINE_LINK_DESTINATION_SOURCE = String.raw`(?:[^\s()]|\([^\s()]*\))+`;
const MARKDOWN_LINK_DESTINATION_SOURCE = String.raw`(!?\[[^\]\n]*\]\()(${INLINE_LINK_DESTINATION_SOURCE})(?=(?:\s+"[^"]*")?\))`;
const REFERENCE_DEFINITION_SOURCE = String.raw`((?:(?:[ \t]*>[ \t]?)|(?:[ \t]*(?:[-*+]|\d+[.)])[ \t]+))*(?: {0,3})\[[^\]\n]+\]:[ \t]*(?:\n[ \t]*)?)(?:<([^>\n]*)>|([^\s\n]+))`;
const REFERENCE_STYLE_LINK_SOURCE = String.raw`!?\[[^\]\n]+\]\[[^\]\n]*\]`;
const WIKI_LINK_SOURCE = String.raw`(!?\[\[)([^\]|\n]+)(\|[^\]\n]*)?(\]\])`;
const AUTOLINK_DESTINATION_SOURCE = String.raw`[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*`;
const AUTOLINK_SOURCE = String.raw`<(${AUTOLINK_DESTINATION_SOURCE})>`;
const MARKDOWN_LINK_SYNTAX = new RegExp(
  String.raw`(?:^${REFERENCE_DEFINITION_SOURCE}|${MARKDOWN_LINK_DESTINATION_SOURCE}|${REFERENCE_STYLE_LINK_SOURCE}|${WIKI_LINK_SOURCE}|${AUTOLINK_SOURCE})`,
  "gm"
);

type DestinationReplace = (destination: string) => string;

/**
 * Replace link destinations in one scan, so autolinks inside visible labels and
 * wiki aliases are not treated as link targets.
 */
function replaceMarkdownSyntax(
  text: string,
  replaceDestination: DestinationReplace,
  replaceAutolink?: DestinationReplace
): string {
  return text.replace(
    MARKDOWN_LINK_SYNTAX,
    (
      match: string,
      referencePrefix: string | undefined,
      angleDestination: string | undefined,
      plainDestination: string | undefined,
      inlinePrefix: string | undefined,
      inlineDestination: string | undefined,
      wikiPrefix: string | undefined,
      wikiTarget: string | undefined,
      wikiAlias: string | undefined,
      wikiClose: string | undefined,
      autolinkDestination: string | undefined
    ): string => {
      if (referencePrefix !== undefined) {
        if (angleDestination !== undefined) return `${referencePrefix}<${replaceDestination(angleDestination)}>`;
        return `${referencePrefix}${replaceDestination(plainDestination ?? "")}`;
      }
      if (inlinePrefix !== undefined && inlineDestination !== undefined) {
        return `${inlinePrefix}${replaceDestination(inlineDestination)}`;
      }
      if (wikiPrefix !== undefined && wikiTarget !== undefined && wikiClose !== undefined) {
        return `${wikiPrefix}${replaceDestination(wikiTarget)}${wikiAlias ?? ""}${wikiClose}`;
      }
      if (autolinkDestination !== undefined) {
        return replaceAutolink
          ? replaceAutolink(autolinkDestination)
          : `<${replaceDestination(autolinkDestination)}>`;
      }
      return match;
    }
  );
}

/** Replace standalone Markdown autolinks, skipping labels, aliases and definitions. */
export function replaceMarkdownAutolinks(text: string, replace: DestinationReplace): string {
  return replaceMarkdownSyntax(text, (destination) => destination, replace);
}

/** Standalone Markdown autolink URLs outside labels, aliases and definitions. */
export function findMarkdownAutolinkTargets(text: string): string[] {
  const targets: string[] = [];
  replaceMarkdownAutolinks(text, (destination) => {
    targets.push(destination);
    return destination;
  });
  return targets;
}

/**
 * Replace link targets: inline Markdown destinations, reference definitions,
 * Obsidian wiki-link targets (including embeds) and Markdown autolinks.
 * Wiki-link aliases and link labels are left intact because they are visible
 * text, not targets.
 */
export function replaceMarkdownLinkDestinations(text: string, replace: DestinationReplace): string {
  return replaceMarkdownSyntax(text, replace);
}

/** Blank out link targets, keeping every offset. */
export function maskMarkdownLinkDestinations(text: string): string {
  return replaceMarkdownLinkDestinations(text, (destination) => " ".repeat(destination.length));
}

export interface LinkDisplayTextRange {
  from: number;
  to: number;
}

/** Visible label and alias ranges of Markdown links and Obsidian wiki links. */
export function findLinkDisplayTextRanges(text: string): LinkDisplayTextRange[] {
  const ranges: LinkDisplayTextRange[] = [];
  const markdownLabel = /!?\[([^\]\n]+)\](?=\(|\[)/g;
  let match: RegExpExecArray | null;

  while ((match = markdownLabel.exec(text))) {
    const open = match.index + match[0].indexOf("[");
    ranges.push({ from: open + 1, to: open + 1 + match[1].length });
  }

  const wikiAlias = /!?\[\[[^\]|\n]+\|([^\]\n]+)\]\]/g;
  while ((match = wikiAlias.exec(text))) {
    const bar = match.index + match[0].indexOf("|");
    ranges.push({ from: bar + 1, to: bar + 1 + match[1].length });
  }

  return ranges;
}

/**
 * Detect whether `pos` is inside math, text or a code block.
 *
 * This is intentionally a small, dependency-free scanner rather than a
 * Markdown syntax-tree lookup: snippets expand while the user types, and the
 * scanner gives a stable answer at the cursor position.
 */
export function detectMode(doc: string, pos: number): EditorMode {
  const prefix = doc.slice(0, Math.max(0, Math.min(pos, doc.length)));
  const lines = prefix.split("\n");
  let fence: string | null = null;
  const state: MathScanState = { kind: null };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const isLast = index === lines.length - 1;

    if (fence) {
      const close = new RegExp(`^\\s*${fence === "```" ? "`{3,}" : "~{3,}"}\\s*$`).test(line);
      if (close) {
        if (isLast) return "text";
        fence = null;
      } else if (isLast) {
        return "code";
      }
      continue;
    }

    const opening = /^\s*(`{3,}|~{3,})/.exec(line);
    if (opening) {
      fence = opening[1].startsWith("`") ? "```" : "~~~";
      if (isLast) return "code";
      continue;
    }

    scanMathLine(maskInlineCode(line), state, !isLast);
  }

  if (fence) return "code";

  // Inline code on the current line wins over math delimiters inside it.
  const lastLine = lines[lines.length - 1] ?? "";
  if (inlineCodeAt(lastLine, lastLine.length)) return "code";

  if (state.kind === "env") return "env";
  if (state.kind === "block") return "block";
  if (state.kind === "inline") return "inline";

  return "text";
}

export function modeAllows(snippet: Snippet, mode: EditorMode): boolean {
  if (mode === "code") return false;
  if (snippet.mode === "any") return true;
  if (snippet.mode === "math") return mode === "inline" || mode === "block" || mode === "env";
  return mode === "text";
}

export interface SnippetMatch {
  snippet: Snippet;
  /** Absolute document offset where the trigger starts. */
  from: number;
  /** Absolute document offset where the trigger ends. */
  to: number;
  groups?: RegExpExecArray;
}

interface RelativeMatch {
  from: number;
  to: number;
  groups?: RegExpExecArray;
  usedBoundary: boolean;
}

const WORD_ONLY = /^[A-Za-z]+$/;
const BOUNDARY = /[^A-Za-z0-9\\]/;
const WORD_CHAR = /[A-Za-z0-9]/;

function normalizeRegexFlags(flags: string | undefined): string {
  // The trigger is matched against a single line; m has no useful meaning and
  // would let `$` match before the cursor.
  const cleaned = (flags ?? "").replace(/[^ius]/g, "");
  return cleaned;
}

function matchLiteral(prefix: string, snippet: Snippet, expand: "auto" | "tab"): RelativeMatch | null {
  const trigger = snippet.trigger;
  if (!trigger) return null;

  if (expand === "auto" && WORD_ONLY.test(trigger)) {
    // Word triggers wait for a delimiter so that "alpha" does not expand in
    // the middle of "alphabet". The delimiter itself is preserved.
    if (prefix.length <= trigger.length) return null;
    const delimiter = prefix.slice(-1);
    if (!BOUNDARY.test(delimiter)) return null;
    const withoutDelimiter = prefix.slice(0, -1);
    if (!withoutDelimiter.endsWith(trigger)) return null;
    return { from: withoutDelimiter.length - trigger.length, to: withoutDelimiter.length, usedBoundary: true };
  }

  if (!prefix.endsWith(trigger)) return null;
  return { from: prefix.length - trigger.length, to: prefix.length, usedBoundary: false };
}

function matchRegex(prefix: string, snippet: Snippet, expand: "auto" | "tab"): RelativeMatch | null {
  let regex: RegExp;
  try {
    regex = new RegExp(`(?:${snippet.trigger})$`, normalizeRegexFlags(snippet.flags));
  } catch {
    return null;
  }

  const match = regex.exec(prefix);
  if (match && match[0].length > 0) {
    return { from: match.index, to: prefix.length, groups: match, usedBoundary: false };
  }

  if (expand === "auto" && prefix.length > 1) {
    const withoutDelimiter = prefix.slice(0, -1);
    const boundaryMatch = regex.exec(withoutDelimiter);
    if (boundaryMatch && boundaryMatch[0].length > 0) {
      return { from: boundaryMatch.index, to: withoutDelimiter.length, groups: boundaryMatch, usedBoundary: true };
    }
  }

  return null;
}

function isForbiddenPrecedingChar(doc: string, from: number, snippet: Snippet): boolean {
  if (from <= 0) return false;
  const previous = doc[from - 1];
  if (previous === "\\") return true;
  if (!snippet.regex && WORD_CHAR.test(snippet.trigger[0] ?? "") && WORD_CHAR.test(previous)) return true;
  return false;
}

/**
 * Find the best snippet at the cursor. Auto snippets only match after a
 * delimiter; Tab snippets match the literal text immediately before the
 * cursor.
 */
export function findSnippetMatch(
  doc: string,
  pos: number,
  snippets: Snippet[],
  expand: "auto" | "tab"
): SnippetMatch | null {
  if (pos < 0 || pos > doc.length) return null;

  const modeNowRaw = detectMode(doc, pos);
  const modeBeforeRaw = pos > 0 ? detectMode(doc, pos - 1) : modeNowRaw;
  const lineStart = doc.lastIndexOf("\n", Math.max(0, pos - 1)) + 1;
  const prefix = doc.slice(lineStart, pos);
  const textCommand = insideMathTextCommand(prefix);
  const modeNow = textCommand ? "text" : modeNowRaw;
  const modeBefore = textCommand ? "text" : modeBeforeRaw;

  const candidates = snippets
    .filter((snippet) => snippet.enabled && snippet.expand === expand)
    .sort((a, b) => b.priority - a.priority || b.trigger.length - a.trigger.length);

  for (const snippet of candidates) {
    const mode = modeNow;
    if (!modeAllows(snippet, mode)) continue;

    const relative = snippet.regex ? matchRegex(prefix, snippet, expand) : matchLiteral(prefix, snippet, expand);
    if (!relative) continue;

    // A word trigger that consumed a delimiter ends before the cursor, so the
    // math context of the trigger itself is the relevant one.
    if (relative.usedBoundary && !modeAllows(snippet, modeBefore)) continue;

    const from = lineStart + relative.from;
    const to = lineStart + relative.to;
    if (isForbiddenPrecedingChar(doc, from, snippet)) continue;

    return { snippet, from, to, groups: relative.groups };
  }

  return null;
}

export function resolveReplacement(snippet: Snippet, groups?: RegExpExecArray, selectedText = ""): string {
  let text = snippet.replacement;
  if (groups) {
    text = text.replace(/\[\[(\d+)\]\]/g, (_match, index: string) => groups[Number(index)] ?? "");
  }
  text = text.split("${VISUAL}").join(selectedText);
  return text;
}

export function modeForExpansion(expansion: string): SnippetMode {
  const trimmed = expansion.trim();
  if (!trimmed) return "any";

  // A complete math block includes its own delimiters, so it is inserted from
  // text. Classifying it as math would make a shortcut created from a selected
  // equation impossible to expand where the user created it.
  if (
    /^\$\$[\s\S]*\$\$$/.test(trimmed) ||
    /^\\\[[\s\S]*\\\]$/.test(trimmed) ||
    /^\\\([\s\S]*\\\)$/.test(trimmed) ||
    /^\$[^$\n]+\$$/.test(trimmed) ||
    /^§§[\s\S]*§§$/.test(trimmed) ||
    /^§[^§\n]+§$/.test(trimmed) ||
    COMPLETE_MATH_ENVIRONMENT.test(trimmed)
  ) {
    return "text";
  }

  // A section, list or non-math environment is text even when it contains math.
  if (
    /^\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\b/.test(trimmed) ||
    startsNonMathEnvironment(trimmed) ||
    /^(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```|~~~)/.test(trimmed)
  ) {
    return "text";
  }

  // Bare math content (\alpha, x^2) is meant to be inserted inside math.
  if (/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/.test(trimmed) || OPEN_MATH_ENVIRONMENT.test(trimmed)) return "math";
  return "any";
}

function startsNonMathEnvironment(text: string): boolean {
  const match = /^\\(begin|end)\{([A-Za-z*]+)\}/.exec(text);
  return match !== null && !MATH_ENVIRONMENT_NAMES.has(match[2]);
}

/** True when the cursor is inside a math-mode text command like \text{...}. */
function insideMathTextCommand(prefix: string): boolean {
  const markers = ["\\text{", "\\mathrm{", "\\operatorname{"];
  let last = -1;
  for (const marker of markers) last = Math.max(last, prefix.lastIndexOf(marker));
  if (last < 0) return false;

  let depth = 0;
  for (let index = prefix.indexOf("{", last); index < prefix.length; index += 1) {
    if (prefix[index] === "{") depth += 1;
    else if (prefix[index] === "}") depth -= 1;
  }
  return depth > 0;
}
