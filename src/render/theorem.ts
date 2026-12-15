import { finishRenderMath, renderMath } from "obsidian";
import type { TheoremBlock } from "./environments";
import { MATH_ENVIRONMENT_SOURCE, mathEnvironmentSource } from "./environments";
import { findDollarMathRanges, maskDollarMath, renderMixedText } from "./latexText";
import { findSectionMath, maskSectionMath } from "../sectionMath";
import { maskCodeFences, maskInlineCode } from "../snippets/matching";

const PARAGRAPH_BREAK = /\n[ \t\r]*\n+/g;

/** Blank out math, including its newlines, for paragraph-boundary scanning. */
function maskForParagraphs(source: string): string {
  const characters = source.split("");
  for (const range of [...findDollarMathRanges(source), ...findSectionMath(source)]) {
    for (let index = range.from; index < range.to; index += 1) characters[index] = " ";
  }
  return characters.join("");
}

/** Split a theorem body into LaTeX text paragraphs without splitting math. */
export function splitTheoremBody(source: string): string[] {
  const normalized = source.replace(/\r\n?/g, "\n");
  const masked = maskForParagraphs(normalized);
  const paragraphs: string[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  PARAGRAPH_BREAK.lastIndex = 0;

  while ((match = PARAGRAPH_BREAK.exec(masked))) {
    paragraphs.push(normalized.slice(cursor, match.index).trim());
    cursor = match.index + match[0].length;
  }
  paragraphs.push(normalized.slice(cursor).trim());
  return paragraphs.filter(Boolean);
}

function renderBodyParagraph(parent: HTMLElement, source: string): void {
  const text = source.trim();
  if (!text) return;

  const paragraph = document.createElement("p");
  renderMixedText(paragraph, text);
  parent.appendChild(paragraph);
}

/** Render text that may contain ordinary math, split only outside that math. */
function renderBodyText(parent: HTMLElement, source: string): void {
  for (const paragraph of splitTheoremBody(source)) renderBodyParagraph(parent, paragraph);
}

/** Display math environments are real blocks inside a theorem, not literal text. */
function renderBody(parent: HTMLElement, source: string): void {
  const masked = maskInlineCode(maskCodeFences(maskDollarMath(maskSectionMath(source))));
  const environment = new RegExp(MATH_ENVIRONMENT_SOURCE, "g");
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = environment.exec(masked))) {
    renderBodyText(parent, source.slice(cursor, match.index));

    const literal = source.slice(match.index, match.index + match[0].length);
    const block = document.createElement("div");
    block.className = "tex-notes-theorem-math";
    try {
      block.appendChild(renderMath(mathEnvironmentSource(literal), true));
      finishRenderMath();
    } catch {
      block.textContent = literal;
    }
    parent.appendChild(block);
    cursor = match.index + match[0].length;
  }

  renderBodyText(parent, source.slice(cursor));
}

/** Build the DOM for a theorem-like block, shared by reading view and live preview. */
export function createTheoremElement(block: TheoremBlock, number: number | null): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.className = `tex-notes-theorem tex-notes-theorem-${block.name}`;

  const header = document.createElement("div");
  header.className = "tex-notes-theorem-header";

  // amsthm's proof takes its optional argument as a replacement heading
  // ("Proof of Theorem 1."), unlike theorem-like environments, where it is a
  // parenthesised subtitle.
  if (block.name === "proof" && block.title) {
    renderMixedText(header, block.title);
  } else {
    header.append(block.label);
    if (number !== null) header.append(` ${number}`);
    if (block.title) {
      const title = document.createElement("span");
      title.className = "tex-notes-theorem-title";
      renderMixedText(title, block.title);
      header.append(" (", title, ")");
    }
  }
  if (block.name !== "abstract") header.append(".");
  wrapper.appendChild(header);

  const body = document.createElement("div");
  body.className = "tex-notes-theorem-body";
  const source = block.body.replace(/\r\n?/g, "\n").replace(/\\label\{[^{}]*\}/g, "");
  renderBody(body, source);
  wrapper.appendChild(body);

  return wrapper;
}
