import { finishRenderMath, MarkdownPostProcessorContext, renderMath } from "obsidian";
import type TeXNotesPlugin from "../main";
import {
  appendText,
  findVisibleSectionMath,
  hasInlineCommand,
  maskVisibleSectionMath,
  renderMixedText,
} from "./latexText";
import {
  findTheoremBlocksWithLines,
  MATH_ENVIRONMENT_SOURCE,
  mathEnvironmentSource,
  planTheoremSection,
  type PositionedTheoremBlock,
} from "./environments";
import { createTheoremElement } from "./theorem";
import { findLinkDisplayTextRanges, findMarkdownAutolinkTargets } from "../snippets/matching";
import { headingLevel, sectionTitleTail, SECTION_OPEN, SECTION_PATTERN } from "./latexBlocks";
import {
  findSectionMath,
  findSoleDisplayBlock,
  sectionMathLiteral,
  sectionSourceAt,
  type SectionMathRange,
} from "../sectionMath";

const MATH_ENVIRONMENT_PARAGRAPH = new RegExp(`^\\s*${MATH_ENVIRONMENT_SOURCE}\\s*$`);

const RICH_INLINE_TAGS = new Set(["STRONG", "EM", "CODE", "A", "U", "SPAN", "BR"]);

function isMathContainer(element: HTMLElement): boolean {
  return (
    element.tagName.toLowerCase() === "mjx-container" ||
    element.classList.contains("math") ||
    element.classList.contains("tex-notes-section-math")
  );
}

function isMathElement(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const element = node as HTMLElement;
  return isMathContainer(element) || element.querySelector("mjx-container") !== null;
}

/**
 * A section title containing inline math is split into a text node, a rendered
 * MathJax element and another text node. Reuse those rendered children so the
 * heading keeps its math instead of leaving the raw \\section command behind.
 */
function extractRichSection(paragraph: HTMLElement): { level: number; nodes: Node[] } | null {
  const children = Array.from(paragraph.childNodes);
  if (!children.length) return null;

  const first = children[0];
  if (first.nodeType !== Node.TEXT_NODE) return null;
  const open = SECTION_OPEN.exec(first.nodeValue ?? "");
  if (!open) return null;

  let hasMath = false;
  for (const child of children) {
    if (child.nodeType === Node.TEXT_NODE) continue;
    if (isMathElement(child)) {
      hasMath = true;
      continue;
    }
    if (child.nodeType === Node.ELEMENT_NODE && RICH_INLINE_TAGS.has((child as HTMLElement).tagName)) continue;
    return null;
  }
  if (!hasMath) return null;

  const last = children[children.length - 1];
  if (last.nodeType !== Node.TEXT_NODE) return null;
  const tail = sectionTitleTail(last.nodeValue ?? "");
  if (tail === null) return null;

  const nodes: Node[] = [];
  const firstRest = (first.nodeValue ?? "").replace(SECTION_OPEN, "");
  if (firstRest) nodes.push(document.createTextNode(firstRest));
  for (let index = 1; index < children.length - 1; index += 1) {
    nodes.push(children[index].cloneNode(true));
  }
  if (tail) nodes.push(document.createTextNode(tail));
  return { level: headingLevel(open[1]), nodes };
}

function processSectionParagraphs(root: HTMLElement): void {
  for (const paragraph of Array.from(root.querySelectorAll<HTMLElement>("p"))) {
    if (paragraph.childElementCount === 0) {
      const match = SECTION_PATTERN.exec(paragraph.textContent ?? "");
      if (!match) continue;

      const level = headingLevel(match[1]);
      const heading = document.createElement(`h${level}`);
      heading.className = `tex-notes-rendered-heading tex-notes-rendered-h${level}`;
      renderMixedText(heading, match[2].trim());
      paragraph.replaceWith(heading);
      continue;
    }

    const rich = extractRichSection(paragraph);
    if (!rich) continue;
    const heading = document.createElement(`h${rich.level}`);
    heading.className = `tex-notes-rendered-heading tex-notes-rendered-h${rich.level}`;
    for (const node of rich.nodes) heading.appendChild(node);
    paragraph.replaceWith(heading);
  }
}

function processMathEnvironmentParagraphs(root: HTMLElement): void {
  for (const paragraph of Array.from(root.querySelectorAll<HTMLElement>("p"))) {
    if (paragraph.childElementCount > 0) continue;
    const text = paragraph.textContent ?? "";
    if (!MATH_ENVIRONMENT_PARAGRAPH.test(text)) continue;

    const container = document.createElement("div");
    container.className = "tex-notes-rendered-math";
    paragraph.replaceWith(renderMathInto(container, mathEnvironmentSource(text), true, text));
  }
}

const SKIPPED_ANCESTORS = new Set(["PRE", "CODE", "SCRIPT", "STYLE", "TEXTAREA"]);

/** Code, raw HTML and already-rendered formulas must stay untouched. */
function isProtectedText(node: Text, root: HTMLElement): boolean {
  for (let parent = node.parentElement; parent && parent !== root; parent = parent.parentElement) {
    if (SKIPPED_ANCESTORS.has(parent.tagName) || isMathContainer(parent)) return true;
  }
  return false;
}

/** Text nodes under `root` that `matches` accepts and that are not protected. */
function collectTextNodes(root: HTMLElement, matches: (value: string) => boolean): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node: Node): number {
      const text = node as Text;
      if (!matches(text.nodeValue ?? "")) return NodeFilter.FILTER_REJECT;
      return isProtectedText(text, root) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });

  const nodes: Text[] = [];
  for (let current = walker.nextNode(); current; current = walker.nextNode()) nodes.push(current as Text);
  return nodes;
}

function hasOnlyTextAndBreaks(element: HTMLElement): boolean {
  return Array.from(element.childNodes).every(
    (node) =>
      node.nodeType === Node.TEXT_NODE ||
      (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName === "BR")
  );
}

function paragraphTextWithBreaks(paragraph: HTMLElement): string {
  let text = "";
  for (const node of Array.from(paragraph.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue ?? "";
    } else if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName === "BR") {
      text += "\n";
    } else {
      text += node.textContent ?? "";
    }
  }
  return text;
}

/** Render math into `element`, keeping the source as text if MathJax fails. */
function renderMathInto(element: HTMLElement, source: string, display: boolean, fallback: string): HTMLElement {
  try {
    element.appendChild(renderMath(source, display));
  } catch {
    element.textContent = fallback;
  }
  return element;
}

function renderSectionMath(source: string, display: boolean, block = false): HTMLElement {
  const wrapper = document.createElement(block ? "div" : "span");
  wrapper.className = display
    ? "tex-notes-section-math tex-notes-section-math-display tex-notes-rendered-math"
    : "tex-notes-section-math tex-notes-section-math-inline";
  return renderMathInto(wrapper, source, display, sectionMathLiteral(source, display));
}

export interface TheoremSectionInfo {
  /** The whole note, used to count environments that came before this section. */
  note: string;
  sourcePath: string;
  lineStart: number;
  lineEnd: number;
}

interface SectionInfo extends TheoremSectionInfo {
  /** This section's own source lines. */
  section: string;
}

function sectionInfo(ctx: MarkdownPostProcessorContext, el: HTMLElement): SectionInfo | null {
  try {
    const info = ctx.getSectionInfo(el);
    if (!info) return null;
    return {
      note: info.text,
      section: sectionSourceAt(info.text, info.lineStart, info.lineEnd),
      sourcePath: ctx.sourcePath,
      lineStart: info.lineStart,
      lineEnd: info.lineEnd,
    };
  } catch {
    return null;
  }
}

let theoremBlockCache:
  | { sourcePath: string; note: string; blocks: PositionedTheoremBlock[] }
  | null = null;
let theoremRenderState: { sourcePath: string; note: string; rendered: Set<number> } | null = null;

/** Visible theorem-like blocks in the note, cached across its section calls. */
function theoremBlocksFor(sourcePath: string, note: string): PositionedTheoremBlock[] {
  if (theoremBlockCache?.sourcePath === sourcePath && theoremBlockCache.note === note) {
    return theoremBlockCache.blocks;
  }

  // Match the live-preview rule: code, $ math and § math do not contain
  // theorem environments that the reader can see. Masking keeps offsets.
  const visible = maskVisibleSectionMath(note);
  const blocks = findTheoremBlocksWithLines(note).filter((block) => visible[block.from] === "\\");
  theoremBlockCache = { sourcePath, note, blocks };
  return blocks;
}

function createTheoremTail(source: string): HTMLElement {
  const tail = document.createElement("div");
  tail.className = "tex-notes-theorem-tail";
  renderMixedText(tail, source);
  return tail;
}

function appendTheoremTail(root: HTMLElement, source: string): void {
  root.appendChild(createTheoremTail(source));
}

function theoremWasRendered(sourcePath: string, note: string, from: number): boolean {
  return (
    theoremRenderState?.sourcePath === sourcePath &&
    theoremRenderState.note === note &&
    theoremRenderState.rendered.has(from)
  );
}

function markTheoremRendered(sourcePath: string, note: string, from: number): void {
  if (theoremRenderState?.sourcePath !== sourcePath || theoremRenderState.note !== note) {
    theoremRenderState = { sourcePath, note, rendered: new Set() };
  }
  theoremRenderState.rendered.add(from);
}

function hideTheoremContinuation(root: HTMLElement): void {
  root.replaceChildren();
  root.classList.add("tex-notes-theorem-continuation");
  root.style.display = "none";
}

/**
 * A theorem-like block may span several blank-line-separated Markdown sections.
 * Reading view processes each section separately, so the section that contains
 * the opening line renders the whole block from source and the sections inside
 * it are emptied. This keeps multi-paragraph proofs intact and gives one stable
 * number per block.
 */
export function processTheoremSection(root: HTMLElement, info: TheoremSectionInfo | null): void {
  if (root.classList.contains("tex-notes-theorem-continuation")) {
    root.classList.remove("tex-notes-theorem-continuation");
    root.style.removeProperty("display");
  }
  if (!info) return;

  const blocks = theoremBlocksFor(info.sourcePath, info.note);
  const block = blocks.find(
    (candidate) => candidate.startLine <= info.lineEnd && candidate.endLine >= info.lineStart
  );
  if (!block) return;

  const plan = planTheoremSection(
    block,
    info.note,
    info.lineStart,
    info.lineEnd,
    theoremWasRendered(info.sourcePath, info.note, block.from)
  );
  if (plan.role === "none") return;
  if (plan.role === "hide") {
    hideTheoremContinuation(root);
    return;
  }

  if (plan.role === "tail") {
    root.replaceChildren();
    appendTheoremTail(root, plan.trailing);
    return;
  }

  const number = block.counter
    ? blocks.filter(
        (candidate) => candidate.counter && candidate.topLevel && candidate.startLine < block.startLine
      ).length + 1
    : null;
  const element = createTheoremElement(block, number);

  if (plan.role === "paragraph") {
    const paragraph = Array.from(root.querySelectorAll<HTMLElement>("p")).find((candidate) =>
      (candidate.textContent ?? "").trimStart().startsWith(`\\begin{${block.name}}`)
    );
    if (!paragraph) return;
    paragraph.replaceWith(element);
    if (plan.trailing) element.after(createTheoremTail(plan.trailing));
  } else {
    root.replaceChildren(element);
    if (plan.trailing) appendTheoremTail(root, plan.trailing);
  }

  markTheoremRendered(info.sourcePath, info.note, block.from);
}

/** A paragraph that is exactly one §§…§§ block becomes a display-math block. */
function processSectionMathParagraphs(root: HTMLElement, rawSource: string | null): void {
  for (const paragraph of Array.from(root.querySelectorAll<HTMLElement>("p"))) {
    if (!hasOnlyTextAndBreaks(paragraph)) continue;
    const block = findSoleDisplayBlock(paragraphTextWithBreaks(paragraph).trim());
    if (!block) continue;
    paragraph.replaceWith(renderSectionMath(rawSource ?? block.source, true, true));
  }
}

/** Turn a literal \§ escape into § in reading view text. */
function processEscapedSectionSigns(root: HTMLElement): void {
  for (const node of collectTextNodes(root, (value) => value.includes("\\§"))) {
    node.nodeValue = (node.nodeValue ?? "").replace(/\\§/g, "§");
  }
}

interface BlockTextRun {
  block: HTMLElement;
  segments: Array<{ node: Text; start: number; end: number; anchor: HTMLElement | null }>;
  text: string;
}

const BLOCK_TAGS = new Set([
  "P",
  "DIV",
  "LI",
  "UL",
  "OL",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "TABLE",
  "THEAD",
  "TBODY",
  "TR",
  "TD",
  "TH",
  "SECTION",
  "ARTICLE",
  "HEADER",
  "FOOTER",
  "ASIDE",
  "FIGURE",
  "FIGCAPTION",
]);

function nearestBlock(node: Text, root: HTMLElement): HTMLElement {
  for (let parent = node.parentElement; parent && parent !== root; parent = parent.parentElement) {
    if (BLOCK_TAGS.has(parent.tagName)) return parent;
  }
  return root;
}

function enclosingAnchor(node: Text, root: HTMLElement): HTMLElement | null {
  for (let parent = node.parentElement; parent && parent !== root; parent = parent.parentElement) {
    if (parent.tagName === "A") return parent;
  }
  return null;
}

function collectBlockTextRuns(root: HTMLElement): BlockTextRun[] {
  const runs: BlockTextRun[] = [];
  let current: BlockTextRun | null = null;

  for (const node of collectTextNodes(root, () => true)) {
    const block = nearestBlock(node, root);
    if (!current || current.block !== block) {
      current = { block, segments: [], text: "" };
      runs.push(current);
    }
    const value = node.nodeValue ?? "";
    const start = current.text.length;
    current.text += value;
    current.segments.push({
      node,
      start,
      end: current.text.length,
      anchor: enclosingAnchor(node, root),
    });
  }

  return runs.filter((run) => run.text.includes("§"));
}

/** Decode common HTML entities that Markdown can turn into real characters. */
function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    })
    .replace(/&#(\d+);/g, (match, decimal: string) => {
      const code = Number.parseInt(decimal, 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    });
}

/** Compare rendered math with source despite Markdown escapes and emphasis. */
function normalizeMathForMatch(value: string): string {
  return value.replace(/\\/g, "").replace(/[*_~]/g, "").replace(/\s+/g, " ").trim();
}

function normalizeMathWithEntities(value: string): string {
  return normalizeMathForMatch(decodeHtmlEntities(value));
}

interface RenderedSectionMath {
  run: BlockTextRun;
  range: SectionMathRange;
  inAnchor: boolean;
  anchorText: string | null;
  source: string | null;
}

function rangeAnchor(run: BlockTextRun, range: SectionMathRange): HTMLElement | null {
  for (const segment of run.segments) {
    if (segment.anchor && segment.start < range.to && segment.end > range.from) return segment.anchor;
  }
  return null;
}

function sameMath(candidate: SectionMathRange, rendered: SectionMathRange): boolean {
  return (
    candidate.display === rendered.display &&
    normalizeMathWithEntities(candidate.source) === normalizeMathWithEntities(rendered.source)
  );
}

/** Prefer source text unless only entity decoding made the rendered text match. */
function sourceForMatchedRange(candidate: SectionMathRange, rendered: SectionMathRange): string {
  if (normalizeMathForMatch(candidate.source) === normalizeMathForMatch(rendered.source)) {
    return candidate.source;
  }
  return rendered.source;
}

function assignSourceRanges(
  rendered: RenderedSectionMath[],
  sourceRanges: SectionMathRange[],
  sourceText: string
): void {
  if (!rendered.length || !sourceRanges.length) return;
  const displayRanges = findLinkDisplayTextRanges(sourceText);
  const autolinkTargets = new Set(
    findMarkdownAutolinkTargets(sourceText).map((target) => normalizeMathWithEntities(target))
  );
  let searchStart = 0;

  for (const candidate of sourceRanges) {
    const display = displayRanges.find(
      (range) => candidate.from >= range.from && candidate.to <= range.to
    );
    const displayText = display ? sourceText.slice(display.from, display.to) : null;

    // Source math in a link label or wiki alias belongs inside that label's
    // anchor. Match its full visible text so it cannot consume an autolink or
    // wiki target anchor that happens to contain the same formula.
    const findMatch = (
      requireAnchor: boolean,
      anchorText?: string,
      skipAutolinkTargets = false
    ): number => {
      for (let index = searchStart; index < rendered.length; index += 1) {
        const item = rendered[index];
        if (item.inAnchor !== requireAnchor) continue;
        if (
          anchorText !== undefined &&
          normalizeMathWithEntities(item.anchorText ?? "") !== normalizeMathWithEntities(anchorText)
        ) {
          continue;
        }
        if (
          skipAutolinkTargets &&
          item.inAnchor &&
          autolinkTargets.has(normalizeMathWithEntities(item.anchorText ?? ""))
        ) {
          continue;
        }
        if (sameMath(candidate, item.range)) return index;
      }
      return -1;
    };

    let matchIndex = -1;
    if (displayText !== null) {
      matchIndex = findMatch(true, displayText);
      if (matchIndex === -1) matchIndex = findMatch(true, undefined, true);
      if (matchIndex === -1) matchIndex = findMatch(false);
    } else {
      matchIndex = findMatch(false);
    }
    if (matchIndex === -1) continue;

    const matched = rendered[matchIndex];
    matched.source = sourceForMatchedRange(candidate, matched.range);
    searchStart = matchIndex + 1;
  }
}

/**
 * Replace math in one block from a flat text view. A formula split by Markdown
 * formatting stays one unit, and inline elements fully inside it are removed.
 */
function replaceBlockSectionMath(run: BlockTextRun, ranges: SectionMathRange[]): void {
  if (!ranges.length) return;

  const segments = new Map(run.segments.map((segment) => [segment.node, segment]));
  let nextRange = 0;

  const containsRunText = (node: Node): boolean => {
    if (node.nodeType === Node.TEXT_NODE) return segments.has(node as Text);
    return Array.from(node.childNodes).some(containsRunText);
  };

  const processText = (node: Text): Array<Node | string> => {
    const segment = segments.get(node);
    if (!segment) return [node];
    const value = node.nodeValue ?? "";
    if (!value) return [];
    const output: Array<Node | string> = [];
    let cursor = segment.start;

    while (nextRange < ranges.length && ranges[nextRange].to <= segment.start) nextRange += 1;

    while (nextRange < ranges.length && ranges[nextRange].from < segment.end) {
      const range = ranges[nextRange];
      if (range.from > cursor) {
        output.push(value.slice(cursor - segment.start, range.from - segment.start));
      }
      if (range.from >= segment.start) output.push(renderSectionMath(range.source, range.display));
      cursor = Math.min(range.to, segment.end);
      if (range.to > segment.end) break;
      nextRange += 1;
    }

    if (cursor < segment.end) output.push(value.slice(cursor - segment.start));
    return output;
  };

  const processElement = (element: HTMLElement): Array<Node | string> => {
    if (!containsRunText(element)) return [element];
    const children: Array<Node | string> = [];
    for (const child of Array.from(element.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) children.push(...processText(child as Text));
      else if (child.nodeType === Node.ELEMENT_NODE) children.push(...processElement(child as HTMLElement));
      else children.push(child);
    }
    if (!children.length) return [];
    element.replaceChildren(...children);
    return [element];
  };

  processElement(run.block);
}

/**
 * Render inline §…§. Source ranges preserve LaTeX escapes and Markdown-split
 * formulas; without section source, rendered text outside link anchors is used.
 */
function processSectionMathText(
  root: HTMLElement,
  sourceRanges: SectionMathRange[] | null,
  sourceText: string
): void {
  const runs = collectBlockTextRuns(root);
  if (!runs.length) return;

  const rendered: RenderedSectionMath[] = [];
  for (const run of runs) {
    for (const range of findSectionMath(run.text)) {
      const anchor = rangeAnchor(run, range);
      rendered.push({
        run,
        range,
        inAnchor: anchor !== null,
        anchorText: anchor?.textContent ?? null,
        source: null,
      });
    }
  }

  if (sourceRanges) {
    assignSourceRanges(rendered, sourceRanges, sourceText);
  } else {
    for (const item of rendered) {
      if (!item.inAnchor) item.source = item.range.source;
    }
  }

  const rangesByRun = new Map<BlockTextRun, SectionMathRange[]>();
  for (const item of rendered) {
    if (item.source === null) continue;
    const list = rangesByRun.get(item.run) ?? [];
    list.push({ ...item.range, source: item.source });
    rangesByRun.set(item.run, list);
  }
  for (const run of runs) {
    const ranges = rangesByRun.get(run);
    if (ranges) replaceBlockSectionMath(run, ranges);
  }
}

function processInlineCommands(root: HTMLElement): void {
  for (const node of collectTextNodes(root, hasInlineCommand)) {
    const fragment = document.createDocumentFragment();
    appendText(fragment, node.nodeValue ?? "");
    node.replaceWith(fragment);
  }
}

/**
 * Reading view support: §…§ and §§…§§ work in every Markdown note; .tex.md
 * notes additionally turn LaTeX section commands and math environments into
 * rendered headings and math.
 */
export function createTexPostProcessor(_plugin: TeXNotesPlugin) {
  return (el: HTMLElement, ctx: MarkdownPostProcessorContext): void => {
    const isTexNote = ctx.sourcePath.toLowerCase().endsWith(".tex.md");
    const info = sectionInfo(ctx, el);
    const displaySource = info ? (findSoleDisplayBlock(info.section)?.source ?? null) : null;
    const sourceRanges = info ? findVisibleSectionMath(info.section) : null;
    const sourceText = info?.section ?? "";

    processSectionMathParagraphs(el, displaySource);
    if (isTexNote) processMathEnvironmentParagraphs(el);
    processSectionMathText(el, sourceRanges, sourceText);
    if (isTexNote) {
      processSectionParagraphs(el);
      processTheoremSection(el, info);
    }
    processEscapedSectionSigns(el);
    if (isTexNote) processInlineCommands(el);
    finishRenderMath();
  };
}
