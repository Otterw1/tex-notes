import { finishRenderMath, renderMath } from "obsidian";
import { maskCodeFences, maskInlineCode, maskMarkdownLinkDestinations } from "../snippets/matching";
import {
  findSectionMath,
  maskSectionMath,
  sectionMathLiteral,
  sectionMathSource,
  type SectionMathRange,
} from "../sectionMath";

const MATH_TOKEN = /(?<!\\)\$\$[\s\S]+?(?<!\\)\$\$|(?<!\\)\$[^$\n]+?(?<!\\)\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]/g;

/** Inline LaTeX text commands rendered by this plugin. */
const INLINE_COMMAND_PATTERN = String.raw`\\(textbf|textit|emph|underline|texttt)\{([^{}]*)\}`;

const INLINE_COMMAND = new RegExp(INLINE_COMMAND_PATTERN, "g");
const INLINE_COMMAND_TEST = new RegExp(INLINE_COMMAND_PATTERN);

const INLINE_COMMAND_TAGS: Record<string, string> = {
  textbf: "strong",
  textit: "em",
  emph: "em",
  underline: "u",
  texttt: "code",
};

function inlineCommandElement(command: string, text: string): HTMLElement {
  const element = document.createElement(INLINE_COMMAND_TAGS[command] ?? "span");
  element.textContent = text;
  return element;
}

/** True when `text` contains an inline text command. */
export function hasInlineCommand(text: string): boolean {
  return INLINE_COMMAND_TEST.test(text);
}

function appendMath(parent: HTMLElement, latex: string, display: boolean, fallback: string): boolean {
  try {
    parent.appendChild(renderMath(latex, display));
    return true;
  } catch {
    parent.append(document.createTextNode(fallback));
    return false;
  }
}

/**
 * Render a small piece of LaTeX-flavoured text: §…§ and ordinary `$…$` math
 * are passed to Obsidian's MathJax renderer, and a few common text commands
 * become real HTML elements. Everything else is inserted as text.
 */
export function renderMixedText(parent: HTMLElement, source: string): void {
  let renderedMath = false;
  let cursor = 0;

  for (const range of findVisibleSectionMath(source)) {
    renderedMath = appendMixedText(parent, source.slice(cursor, range.from)) || renderedMath;
    renderedMath =
      appendMath(parent, range.source, range.display, sectionMathLiteral(range.source, range.display)) ||
      renderedMath;
    cursor = range.to;
  }

  if (appendMixedText(parent, source.slice(cursor))) renderedMath = true;
  if (renderedMath) finishRenderMath();
}

function appendMixedText(parent: HTMLElement, text: string): boolean {
  text = text.replace(/\\§/g, "§");
  let renderedMath = false;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  MATH_TOKEN.lastIndex = 0;

  while ((match = MATH_TOKEN.exec(text))) {
    if (match.index > lastIndex) appendText(parent, text.slice(lastIndex, match.index));
    const token = mathToken(match[0]);
    renderedMath = appendMath(parent, token.latex, token.display, match[0]) || renderedMath;
    lastIndex = MATH_TOKEN.lastIndex;
  }

  if (lastIndex < text.length) appendText(parent, text.slice(lastIndex));
  return renderedMath;
}

export interface DollarMathRange {
  from: number;
  to: number;
}

/** Every complete `$…$`, `$$…$$`, `\(…\)` or `\[…\]` range in `text`. */
export function findDollarMathRanges(text: string): DollarMathRange[] {
  const ranges: DollarMathRange[] = [];
  MATH_TOKEN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MATH_TOKEN.exec(text))) {
    ranges.push({ from: match.index, to: match.index + match[0].length });
  }
  return ranges;
}

/**
 * Blank out existing `$…$`, `$$…$$`, `\(…\)` and `\[…\]` math, keeping every
 * offset and line break, so another scanner cannot pair delimiters inside it.
 */
export function maskDollarMath(text: string): string {
  return text.replace(MATH_TOKEN, (token) => token.replace(/[^\n]/g, " "));
}

/** Blank out fenced code, inline code and link targets, keeping offsets. */
export function maskCodeAndLinkTargets(text: string): string {
  return maskMarkdownLinkDestinations(maskInlineCode(maskCodeFences(text)));
}

function maskSectionMathInput(text: string): string {
  return maskDollarMath(maskCodeAndLinkTargets(text));
}

/** Blank out visible section math, including code, link targets and dollar math. */
export function maskVisibleSectionMath(text: string): string {
  return maskSectionMath(maskSectionMathInput(text));
}

/**
 * Visible § math in Markdown source. Code spans, fenced code, link targets and
 * ordinary dollar math are blanked first so their section signs cannot pair.
 */
export function findVisibleSectionMath(text: string): SectionMathRange[] {
  const masked = maskSectionMathInput(text);
  return findSectionMath(masked).map((range) => ({ ...range, source: sectionMathSource(text, range) }));
}

/** Split a `$…$`, `$$…$$`, `\(…\)` or `\[…\]` token into LaTeX and display mode. */
function mathToken(token: string): { latex: string; display: boolean } {
  if (token.startsWith("$$")) return { latex: token.slice(2, -2), display: true };
  if (token.startsWith("$")) return { latex: token.slice(1, -1), display: false };
  return { latex: token.slice(2, -2), display: token.startsWith("\\[") };
}

/**
 * Append text to a container, turning supported inline commands into HTML
 * elements. Used for mixed text and by the reading-view pass.
 */
export function appendText(container: HTMLElement | DocumentFragment, text: string): void {
  if (!text) return;

  INLINE_COMMAND.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = INLINE_COMMAND.exec(text))) {
    if (match.index > lastIndex) container.append(text.slice(lastIndex, match.index));
    container.appendChild(inlineCommandElement(match[1], match[2]));
    lastIndex = INLINE_COMMAND.lastIndex;
  }

  if (lastIndex < text.length) container.append(text.slice(lastIndex));
}

