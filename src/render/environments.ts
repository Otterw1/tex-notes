/**
 * Shared LaTeX environment definitions.
 *
 * One list owns which environments exist, which are theorem-like, and how they
 * are labelled. The snippet scanner, reading view and live preview all derive
 * their patterns from here, so adding an environment cannot make one surface
 * disagree with another.
 */

export interface MathEnvironmentDefinition {
  name: string;
}

export const MATH_ENVIRONMENTS: readonly MathEnvironmentDefinition[] = [
  { name: "math" },
  { name: "displaymath" },
  { name: "equation" },
  { name: "equation*" },
  { name: "align" },
  { name: "align*" },
  { name: "alignat" },
  { name: "alignat*" },
  { name: "flalign" },
  { name: "flalign*" },
  { name: "gather" },
  { name: "gather*" },
  { name: "multline" },
  { name: "multline*" },
  { name: "eqnarray" },
  { name: "eqnarray*" },
  { name: "split" },
  { name: "cases" },
];

export const MATH_ENVIRONMENT_NAMES = new Set(MATH_ENVIRONMENTS.map((environment) => environment.name));

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Alternation of every math environment name, safe inside a RegExp. */
export const MATH_ENVIRONMENT_NAME_SOURCE = MATH_ENVIRONMENTS.map((environment) =>
  escapeRegExp(environment.name)
).join("|");

/** Match a complete math environment and capture its name and body. */
export const MATH_ENVIRONMENT_SOURCE = String.raw`\\begin\{(${MATH_ENVIRONMENT_NAME_SOURCE})\}([\s\S]*?)\\end\{\1\}`;

/** Convert a LaTeX math environment into something MathJax reliably renders. */
export function mathEnvironmentSource(source: string): string {
  const match = /^\\begin\{([A-Za-z*]+)\}([\s\S]*)\\end\{\1\}$/.exec(source.trim());
  if (!match) return source;

  const environment = match[1];
  const body = match[2].replace(/\\label\{[^{}]*\}/g, "").trim();

  switch (environment) {
    case "equation":
    case "equation*":
    case "displaymath":
    case "math":
      return body;
    case "alignat":
    case "alignat*": {
      // alignat takes a column count, which alignedat also needs.
      const argument = /^\s*\{(\d+)\}/.exec(body);
      const content = argument ? body.slice(argument[0].length) : body;
      return argument
        ? `\\begin{alignedat}{${argument[1]}}${content}\\end{alignedat}`
        : `\\begin{aligned}${content}\\end{aligned}`;
    }
    case "align":
    case "align*":
    case "flalign":
    case "flalign*":
    case "multline":
    case "multline*":
    case "eqnarray":
    case "eqnarray*":
    case "split":
      return `\\begin{aligned}${body}\\end{aligned}`;
    case "gather":
    case "gather*":
      return `\\begin{gathered}${body}\\end{gathered}`;
    case "cases":
      return `\\begin{cases}${body}\\end{cases}`;
    default:
      return source;
  }
}

export interface TheoremEnvironmentDefinition {
  name: string;
  label: string;
  /** Shares the note-wide theorem counter. */
  counter: boolean;
}

export const THEOREM_ENVIRONMENTS: readonly TheoremEnvironmentDefinition[] = [
  { name: "theorem", label: "Theorem", counter: true },
  { name: "lemma", label: "Lemma", counter: true },
  { name: "corollary", label: "Corollary", counter: true },
  { name: "definition", label: "Definition", counter: true },
  { name: "example", label: "Example", counter: true },
  { name: "proof", label: "Proof", counter: false },
  { name: "abstract", label: "Abstract", counter: false },
];

export const THEOREM_ENVIRONMENT_NAMES = new Set(THEOREM_ENVIRONMENTS.map((environment) => environment.name));

const THEOREM_BY_NAME = new Map(THEOREM_ENVIRONMENTS.map((environment) => [environment.name, environment]));

export function theoremEnvironment(name: string): TheoremEnvironmentDefinition | undefined {
  return THEOREM_BY_NAME.get(name);
}

const THEOREM_ENVIRONMENT_NAME_SOURCE = THEOREM_ENVIRONMENTS.map((environment) =>
  escapeRegExp(environment.name)
).join("|");

/** Match a theorem-like block: name, optional `[Title]`, and body. */
export const THEOREM_ENVIRONMENT_SOURCE = String.raw`\\begin\{(${THEOREM_ENVIRONMENT_NAME_SOURCE})\}[ \t]*(?:\r?\n[ \t]*)?(?:\[([^\]]*)\])?([\s\S]*?)\\end\{\1\}`;

export interface TheoremBlock {
  name: string;
  label: string;
  counter: boolean;
  title: string;
  body: string;
  from: number;
  to: number;
}

export interface PositionedTheoremBlock extends TheoremBlock {
  /** 0-based line containing `\begin{...}`. */
  startLine: number;
  /** 0-based line containing `\end{...}`. */
  endLine: number;
  /** Starts at column 0–3, so it is a Markdown block rather than indented code. */
  topLevel: boolean;
}

/** True when `from` starts a Markdown block at column 0–3. */
export function isTopLevelTheoremStart(text: string, from: number): boolean {
  const lineStart = text.lastIndexOf("\n", from - 1) + 1;
  return /^ {0,3}$/.test(text.slice(lineStart, from));
}

function lineNumberAt(text: string, offset: number): number {
  let line = 0;
  for (let index = 0; index < offset; index += 1) {
    if (text.charCodeAt(index) === 10) line += 1;
  }
  return line;
}

function lineStartAt(text: string, line: number): number {
  let offset = 0;
  for (let index = 0; index < line; index += 1) {
    const next = text.indexOf("\n", offset);
    if (next === -1) return text.length;
    offset = next + 1;
  }
  return offset;
}

function lineEndAt(text: string, line: number): number {
  const start = lineStartAt(text, line);
  const next = text.indexOf("\n", start);
  return next === -1 ? text.length : next;
}

/** Theorem-like blocks with the line positions both views need for layout. */
export function findTheoremBlocksWithLines(text: string): PositionedTheoremBlock[] {
  return findTheoremBlocks(text).map((block) => ({
    ...block,
    startLine: lineNumberAt(text, block.from),
    endLine: lineNumberAt(text, block.to - 1),
    topLevel: isTopLevelTheoremStart(text, block.from),
  }));
}

export type TheoremSectionRole = "render" | "paragraph" | "hide" | "tail" | "none";

export interface TheoremSectionPlan {
  role: TheoremSectionRole;
  /** Text after `\end{...}` in this section, when the block ends here. */
  trailing: string;
}

/**
 * Decide what one blank-line-separated reading-view section should do with a
 * theorem block. The opening section renders the whole block when the block is
 * its first content, or replaces just the theorem paragraph when a heading or
 * other content comes first. Later sections inside a block are hidden only
 * after the opening section actually rendered it; a section that also has text
 * after `\end{...}` keeps that text as a tail.
 */
export function planTheoremSection(
  block: PositionedTheoremBlock,
  note: string,
  lineStart: number,
  lineEnd: number,
  rendered: boolean
): TheoremSectionPlan {
  if (block.startLine > lineEnd || block.endLine < lineStart) {
    return { role: "none", trailing: "" };
  }

  const sectionStart = lineStartAt(note, lineStart);
  const sectionEnd = lineEndAt(note, lineEnd);

  if (block.startLine >= lineStart) {
    if (!block.topLevel) return { role: "none", trailing: "" };

    const prefix = note.slice(sectionStart, block.from).trim();
    if (prefix === "") {
      return { role: "render", trailing: note.slice(block.to, sectionEnd).trim() };
    }
    return { role: "paragraph", trailing: note.slice(block.to, sectionEnd).trim() };
  }

  if (!rendered) return { role: "none", trailing: "" };
  if (block.endLine > lineEnd) return { role: "hide", trailing: "" };

  const trailing = note.slice(block.to, sectionEnd).trim();
  return trailing ? { role: "tail", trailing } : { role: "hide", trailing: "" };
}

/** Every theorem-like block in `text`, in source order. */
export function findTheoremBlocks(text: string): TheoremBlock[] {
  const pattern = new RegExp(THEOREM_ENVIRONMENT_SOURCE, "g");
  const blocks: TheoremBlock[] = [];
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    const definition = theoremEnvironment(match[1]);
    if (!definition) continue;

    blocks.push({
      name: definition.name,
      label: definition.label,
      counter: definition.counter,
      title: (match[2] ?? "").trim(),
      body: match[3].trim(),
      from: match.index,
      to: match.index + match[0].length,
    });
  }

  return blocks;
}

/** The block when `text` is exactly one theorem-like environment. */
export function findSoleTheoremBlock(text: string): TheoremBlock | null {
  const blocks = findTheoremBlocks(text);
  if (blocks.length !== 1) return null;

  const block = blocks[0];
  if (text.slice(0, block.from).trim() !== "" || text.slice(block.to).trim() !== "") return null;
  return block;
}
