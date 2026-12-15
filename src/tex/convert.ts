/**
 * Markdown → LaTeX conversion for .tex.md notes.
 *
 * This is intentionally conservative: math, code and explicit LaTeX blocks are
 * passed through untouched; Markdown structure becomes the corresponding
 * LaTeX structure. The output is a complete, standalone document.
 */

export interface InlineToLatexOptions {
  /** Resolve an Obsidian link target to a path the local TeX compiler can open. */
  resolveImagePath?: (target: string) => string | null;
}

import { findDisplayDelimiter, replaceSectionMath, type SectionMathRange } from "../sectionMath";
import { THEOREM_ENVIRONMENT_NAMES } from "../render/environments";
import {
  INLINE_LINK_DESTINATION_SOURCE,
  replaceMarkdownAutolinks,
  replaceMarkdownLinkDestinations,
} from "../snippets/matching";

const INLINE_IMAGE = new RegExp(
  String.raw`!\[([^\]]*)\]\((${INLINE_LINK_DESTINATION_SOURCE})(?:\s+"[^"]*")?\)`,
  "g"
);
const INLINE_LINK = new RegExp(
  String.raw`\[([^\]]+)\]\((${INLINE_LINK_DESTINATION_SOURCE})(?:\s+"[^"]*")?\)`,
  "g"
);

export interface LatexDocumentOptions extends InlineToLatexOptions {
  documentClass?: string;
  fontSize?: string;
  margin?: string;
  extraPreamble?: string;
  engine?: "pdflatex" | "lualatex" | "xelatex";
  /** Used when the note has no frontmatter title. */
  title?: string;
}

export interface ParsedNote {
  frontmatter: Record<string, string>;
  body: string;
}

const HEADING_COMMANDS = ["section", "subsection", "subsubsection", "paragraph", "subparagraph"];

const RAW_COMMAND = /^\s*\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph|label|cite|ref|includegraphics|bibliography|bibliographystyle|appendix|maketitle|tableofcontents|newpage|clearpage)\b/;

export function splitFrontmatter(markdown: string): ParsedNote {
  const normalized = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(normalized);
  if (!match) return { frontmatter: {}, body: normalized };

  const frontmatter: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const pair = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!pair) continue;
    let value = pair[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (value.startsWith("[") && value.endsWith("]")) {
      value = value
        .slice(1, -1)
        .split(",")
        .map((part) => part.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean)
        .join(", ");
    }
    frontmatter[pair[1].toLowerCase()] = value;
  }

  return { frontmatter, body: normalized.slice(match[0].length) };
}

export function escapeLatexText(text: string): string {
  return text
    .replace(/%/g, "\\%")
    .replace(/&/g, "\\&")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/(?<!\\)\$/g, "\\$")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function escapeUrl(url: string): string {
  return url
    .replace(/\\/g, "/")
    .replace(/§/g, "%C2%A7")
    .replace(/%/g, "\\%")
    .replace(/#/g, "\\#")
    .replace(/&/g, "\\&")
    .replace(/_/g, "\\_");
}

function imageTarget(target: string, options: InlineToLatexOptions): string {
  const resolved = options.resolveImagePath?.(target) ?? target;
  const escaped = escapeUrl(resolved);
  return /\s/.test(resolved) ? `"${escaped}"` : escaped;
}

function escapeVerbatim(code: string): string {
  return code
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\$/g, "\\$")
    .replace(/&/g, "\\&")
    .replace(/#/g, "\\#")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/~/g, "\\textasciitilde{}");
}

/** Convert section-sign math while sheltering link targets that contain §. */
function replaceSectionMathOutsideLinks(
  text: string,
  convert: (range: SectionMathRange) => string
): string {
  const destinations: string[] = [];
  const protectedText = replaceMarkdownLinkDestinations(text, (destination) => {
    const token = `\u0001${destinations.length}\u0001`;
    destinations.push(destination);
    return token;
  });
  return replaceSectionMath(protectedText, convert).replace(
    /\u0001(\d+)\u0001/g,
    (_match, index: string) => destinations[Number(index)] ?? ""
  );
}

/**
 * Convert inline Markdown to LaTeX. Math and code are protected first, then
 * text is escaped, then emphasis is applied, so inserted commands are never
 * escaped by mistake.
 */
export function inlineToLatex(input: string, options: InlineToLatexOptions = {}): string {
  const placeholders: string[] = [];
  const keep = (value: string): string => {
    placeholders.push(value);
    return `\u0000${placeholders.length - 1}\u0000`;
  };

  let text = input;

  // Protect inline code first, so delimiters written as examples stay literal.
  text = text.replace(/`([^`]+)`/g, (_match, code: string) => keep(`\\texttt{${escapeVerbatim(code)}}`));

  // Existing dollar math is protected before § conversion: a literal § inside
  // $…$ must not acquire a second pair of dollars. §…§ and §§…§§ become
  // ordinary LaTeX math delimiters afterwards.
  text = text.replace(
    /(?<!\\)\$\$([\s\S]+?)(?<!\\)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g,
    (match) => keep(match)
  );

  // A link target is a URL or note path, not prose. Protect all link targets
  // from section-math conversion so their delimiters cannot pair or become math.
  text = replaceSectionMathOutsideLinks(text, (range) =>
    keep(range.display ? "$$" + range.source + "$$" : "$" + range.source + "$")
  );

  // An escaped section sign is literal prose, not a delimiter.
  text = text.replace(/\\§/g, "§");

  text = text.replace(INLINE_IMAGE, (_match, alt: string, url: string) => {
    if (/^(?:https?:)?\/\//i.test(url)) {
      return keep(`\\href{${escapeUrl(url)}}{${escapeLatexText(alt || url)}}`);
    }
    return keep(`\\includegraphics[width=0.8\\linewidth]{${imageTarget(url, options)}}`);
  });

  text = text.replace(INLINE_LINK, (_match, label: string, url: string) =>
    keep(`\\href{${escapeUrl(url)}}{${escapeLatexText(label)}}`)
  );

  text = replaceMarkdownAutolinks(text, (url) =>
    keep(`\\href{${escapeUrl(url)}}{${escapeLatexText(url)}}`)
  );

  text = text.replace(/!\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, target: string, alias?: string) => {
    const cleanTarget = target.split("#")[0].trim();
    if (!/\.(png|jpe?g|pdf|svg|gif|webp|eps)$/i.test(cleanTarget)) {
      return keep(escapeLatexText(alias ?? cleanTarget));
    }
    return keep(`\\includegraphics[width=0.8\\linewidth]{${imageTarget(cleanTarget, options)}}`);
  });

  text = text.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, target: string, alias?: string) =>
    keep(escapeLatexText(alias ?? target))
  );

  text = text.replace(/<br\s*\/?>/gi, "\\\\");
  text = text.replace(/<(?!https?:\/\/|mailto:)[^>]+>/g, "");

  text = escapeLatexText(text);

  text = text.replace(/\*\*([^*\n]+?)\*\*/g, (_match, inner: string) => keep(`\\textbf{${inner}}`));
  text = text.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, (_match, prefix: string, inner: string) => `${prefix}${keep(`\\emph{${inner}}`)}`);

  for (let pass = 0; pass < 12 && text.includes("\u0000"); pass += 1) {
    text = text.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => placeholders[Number(index)] ?? "");
  }

  return text;
}

function parseTableRow(line: string): string[] {
  let value = line.trim();
  if (value.startsWith("|")) value = value.slice(1);
  if (value.endsWith("|")) value = value.slice(0, -1);

  const cells: string[] = [];
  let current = "";
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === "\\" && value[index + 1] === "|") {
      current += "|";
      index += 1;
    } else if (char === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function isTableRow(line: string): boolean {
  return /^\s*\|.*\|\s*$/.test(line);
}

function alignmentFor(cell: string): "l" | "c" | "r" {
  const trimmed = cell.trim();
  if (trimmed.startsWith(":") && trimmed.endsWith(":")) return "c";
  if (trimmed.endsWith(":")) return "r";
  return "l";
}

function stripCallout(line: string): string {
  const match = /^\[!([A-Za-z-]+)\]\s*(.*)$/.exec(line.trim());
  if (!match) return line;
  const type = match[1].charAt(0).toUpperCase() + match[1].slice(1);
  return `**${type}** ${match[2]}`.trim();
}

function isRawEnvironmentStart(line: string): RegExpExecArray | null {
  return /^\s*\\begin\{([A-Za-z*]+)\}/.exec(line);
}

interface SectionMathBlock {
  end: number;
  source: string;
}

/**
 * Read a line-aligned §§…§§ block before list, heading, environment and
 * blank-line handling can split or reinterpret its contents.
 */
function readSectionMathBlock(lines: string[], start: number): SectionMathBlock | null {
  const openingLine = lines[start] ?? "";
  const opening = findDisplayDelimiter(openingLine);
  if (opening === -1 || openingLine.slice(0, opening).trim() !== "") return null;

  const parts: string[] = [];
  let from = opening + 2;

  for (let cursor = start; cursor < lines.length; cursor += 1) {
    const line = lines[cursor];
    const close = findDisplayDelimiter(line, from);

    if (close === -1) {
      parts.push(line.slice(from));
      from = 0;
      continue;
    }

    // Stray text after the closer is left to the inline conversion so no prose
    // silently disappears.
    if (line.slice(close + 2).trim() !== "") return null;
    parts.push(line.slice(from, close));

    const source = parts.join("\n").trim();
    return source ? { end: cursor, source } : null;
  }

  return null;
}

function atBlockStart(text: string, index: number): boolean {
  const lineStart = text.lastIndexOf("\n", index - 1) + 1;
  return /^ {0,3}$/.test(text.slice(lineStart, index));
}

function skipTrivia(text: string, index: number): number {
  for (;;) {
    if (index >= text.length) return index;
    const char = text[index];
    if (char === " " || char === "\t" || char === "\n" || char === "\r") {
      index += 1;
      continue;
    }
    if (char === "%") {
      const lineStart = text.lastIndexOf("\n", index - 1) + 1;
      const prefix = text.slice(lineStart, index);
      // Skip comments at column 0–3 and trailing comments. A four-space
      // comment is an indented code block, not leading LaTeX trivia.
      if (!/^\s*$/.test(prefix) || /^ {0,3}$/.test(prefix)) {
        const newline = text.indexOf("\n", index);
        if (newline === -1) return text.length;
        index = newline + 1;
        continue;
      }
    }
    return index;
  }
}

function skipBraceGroup(text: string, index: number): number | null {
  if (text[index] !== "{") return null;
  let depth = 0;
  for (let cursor = index; cursor < text.length; cursor += 1) {
    const char = text[cursor];
    if (char === "\\") {
      cursor += 1;
      continue;
    }
    if (char === "%") {
      const newline = text.indexOf("\n", cursor);
      if (newline === -1) return null;
      cursor = newline;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return cursor + 1;
    }
  }
  return null;
}

function startsWithDocumentClass(body: string): boolean {
  let index = skipTrivia(body, 0);

  while (index < body.length) {
    if (!atBlockStart(body, index)) return false;

    const command = /^(?:\\PassOptionsToPackage|\\PassOptionsToClass)\b/.exec(body.slice(index));
    if (!command) return /^\\documentclass\b/.test(body.slice(index));

    index += command[0].length;
    for (let group = 0; group < 2; group += 1) {
      index = skipTrivia(body, index);
      const end = skipBraceGroup(body, index);
      if (end === null) return false;
      index = end;
    }
    index = skipTrivia(body, index);
  }

  return false;
}

export function markdownToLatex(markdown: string, options: LatexDocumentOptions = {}): string {
  const { frontmatter, body } = splitFrontmatter(markdown);

  // Already a complete LaTeX document: do not wrap it a second time. Skip
  // leading trivia and pre-class options, but require \documentclass at
  // column 0–3 so fenced or indented examples cannot bypass the wrapper.
  if (startsWithDocumentClass(body)) {
    return `${body.trim()}\n`;
  }

  const lines = body.split("\n");
  const output: string[] = [];

  let paragraph: string[] = [];
  let listStack: Array<{ type: "itemize" | "enumerate"; indent: number }> = [];
  let quoteLines: string[] = [];
  let inCode = false;
  const inline = (text: string): string => inlineToLatex(text, options);
  let codeLanguage = "";
  let codeLines: string[] = [];

  const flushParagraph = (): void => {
    if (!paragraph.length) return;
    const text = paragraph.map((line) => line.trim()).filter(Boolean).join(" ");
    paragraph = [];
    if (!text) return;
    output.push(inline(text));
    output.push("");
  };

  const closeList = (): void => {
    const frame = listStack.pop();
    if (frame) output.push(`\\end{${frame.type}}`);
  };

  const closeLists = (): void => {
    while (listStack.length) closeList();
    if (output[output.length - 1]?.startsWith("\\end{")) output.push("");
  };

  const flushQuote = (): void => {
    if (!quoteLines.length) return;
    const content = quoteLines.map((line) => inline(line)).join("\n\n");
    quoteLines = [];
    output.push("\\begin{quote}", content, "\\end{quote}", "");
  };

  const finishCode = (): void => {
    const content = codeLines.join("\n");
    codeLines = [];
    const language = codeLanguage;
    codeLanguage = "";
    if (language === "tikz" || language === "latex" || language === "tex") {
      if (language === "tikz" && !/\\begin\{(tikzpicture|axis|circuitikz|tikzcd)\}/.test(content)) {
        output.push("\\begin{tikzpicture}", content, "\\end{tikzpicture}", "");
      } else {
        output.push(content, "");
      }
    } else if (language === "math" || language === "latex-math") {
      output.push("\\[", content, "\\]", "");
    } else {
      output.push("\\begin{verbatim}", content, "\\end{verbatim}", "");
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const line = rawLine.replace(/\t/g, "  ");

    if (inCode) {
      const closing = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
      if (closing) {
        inCode = false;
        finishCode();
      } else {
        codeLines.push(rawLine);
      }
      continue;
    }

    const opening = /^\s*(`{3,}|~{3,})\s*([A-Za-z0-9_+-]*)\s*$/.exec(line);
    if (opening) {
      flushParagraph();
      closeLists();
      flushQuote();
      inCode = true;
      codeLanguage = opening[2].toLowerCase();
      codeLines = [];
      continue;
    }

    const sectionMath = readSectionMathBlock(lines, index);
    if (sectionMath) {
      flushParagraph();
      closeLists();
      flushQuote();
      output.push("$$", sectionMath.source, "$$", "");
      index = sectionMath.end;
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      closeLists();
      flushQuote();
      continue;
    }

    if (quoteLines.length) {
      const more = /^\s*>\s?(.*)$/.exec(line);
      if (more) {
        quoteLines.push(more[1]);
        continue;
      }
      flushQuote();
    }

    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph();
      closeLists();
      if (!quoteLines.length) {
        quoteLines.push(stripCallout(quote[1]));
      } else {
        quoteLines.push(quote[1]);
      }
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      closeLists();
      const level = Math.min(heading[1].length, HEADING_COMMANDS.length);
      output.push(`\\${HEADING_COMMANDS[level - 1]}{${inline(heading[2].trim())}}`, "");
      continue;
    }

    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      flushParagraph();
      closeLists();
      output.push("\\par\\noindent\\rule{\\linewidth}{0.4pt}\\par", "");
      continue;
    }

    const listItem = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (listItem) {
      flushParagraph();
      flushQuote();
      const indent = listItem[1].length;
      const type: "itemize" | "enumerate" = /^\d/.test(listItem[2]) ? "enumerate" : "itemize";

      while (
        listStack.length &&
        (indent < listStack[listStack.length - 1].indent ||
          (indent === listStack[listStack.length - 1].indent && listStack[listStack.length - 1].type !== type))
      ) {
        closeList();
      }

      if (!listStack.length || indent > listStack[listStack.length - 1].indent) {
        listStack.push({ type, indent });
        output.push(`\\begin{${type}}`);
      }

      output.push(`  \\item ${inline(listItem[3])}`);
      continue;
    }

    if (isTableRow(line) && isTableSeparator(lines[index + 1] ?? "")) {
      flushParagraph();
      closeLists();
      const header = parseTableRow(line);
      const separators = parseTableRow(lines[index + 1] ?? "");
      const alignments = header.map((_cell, cellIndex) => alignmentFor(separators[cellIndex] ?? "---"));
      output.push("\\begin{table}[htbp]", "  \\centering", `  \\begin{tabular}{${alignments.join("")}}`, "    \\hline");
      output.push(`    ${header.map((cell) => inline(cell)).join(" & ")} \\\\`);
      output.push("    \\hline");

      let rowIndex = index + 2;
      while (rowIndex < lines.length && isTableRow(lines[rowIndex])) {
        const cells = parseTableRow(lines[rowIndex]);
        output.push(`    ${cells.map((cell) => inline(cell)).join(" & ")} \\\\`);
        rowIndex += 1;
      }
      output.push("    \\hline", "  \\end{tabular}", "\\end{table}", "");
      index = rowIndex - 1;
      continue;
    }

    const environment = isRawEnvironmentStart(line);
    if (environment) {
      flushParagraph();
      closeLists();
      flushQuote();
      const env = environment[1];
      const endPattern = new RegExp(`\\\\end\\{${env.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\}`);
      const collected: string[] = [];
      let cursor = index;
      while (cursor < lines.length) {
        collected.push(lines[cursor]);
        if (endPattern.test(lines[cursor])) break;
        cursor += 1;
      }

      if (THEOREM_ENVIRONMENT_NAMES.has(env)) {
        // article's abstract has no optional argument. Keep the title by
        // rendering it as a centred line inside the abstract.
        if (env === "abstract") {
          let title: string | null = null;
          const sameLine = /^(\s*\\begin\{abstract\})\s*\[([^\]]*)\]\s*$/.exec(collected[0]);
          if (sameLine) {
            collected[0] = sameLine[1];
            title = sameLine[2].trim();
          } else {
            const nextLine = /^\s*\[([^\]]*)\]\s*$/.exec(collected[1] ?? "");
            if (nextLine) {
              collected.splice(1, 1);
              title = nextLine[1].trim();
            }
          }
          if (title) {
            collected[0] = `${collected[0]}\n\\begin{center}\\textit{${inline(title)}}\\end{center}`;
          }
        } else {
          // TeX accepts an optional argument after the whitespace that follows
          // \begin{...}; keep it on the begin line so the exported source is
          // unambiguous for every theorem-like environment.
          const nextTitle = /^\s*\[([^\]]*)\]\s*$/.exec(collected[1] ?? "");
          if (nextTitle && /^\s*\\begin\{[A-Za-z*]+\}\s*$/.test(collected[0])) {
            collected[0] = `${collected[0].trim()}[${nextTitle[1]}]`;
            collected.splice(1, 1);
          }
        }

        // Reading view and live preview render § math inside these blocks; the
        // exported source must do the same rather than leaving § delimiters.
        const theoremSource = replaceSectionMathOutsideLinks(collected.join("\n"), (range) =>
          range.display ? `$$${range.source}$$` : `$${range.source}$`
        );
        output.push(...theoremSource.split("\n"), "");
      } else {
        output.push(...collected, "");
      }
      index = cursor;
      continue;
    }

    if (/^\s*\\\[/.test(line)) {
      flushParagraph();
      closeLists();
      const collected: string[] = [];
      let cursor = index;
      while (cursor < lines.length) {
        collected.push(lines[cursor]);
        if (/\\\]/.test(lines[cursor])) break;
        cursor += 1;
      }
      output.push(...collected, "");
      index = cursor;
      continue;
    }

    if (/^\s*\$\$/.test(line)) {
      flushParagraph();
      closeLists();
      const collected: string[] = [];
      let cursor = index;
      const closesOnSameLine = (line.match(/\$\$/g) ?? []).length >= 2;
      while (cursor < lines.length) {
        collected.push(lines[cursor]);
        if (closesOnSameLine || (cursor > index && /\$\$/.test(lines[cursor]))) break;
        cursor += 1;
      }
      output.push(...collected, "");
      index = cursor;
      continue;
    }

    if (RAW_COMMAND.test(line)) {
      flushParagraph();
      closeLists();
      flushQuote();
      output.push(line.trim(), "");
      continue;
    }

    // Keep each reference definition on its own line so its target stays a
    // protected link target instead of being joined with paragraph text.
    if (/^ {0,3}\[[^\]\n]+\]:[ \t]*(?:<[^>\n]*>|\S)/.test(line)) {
      flushParagraph();
      closeLists();
      flushQuote();
      output.push(inline(line.trim()), "");
      continue;
    }

    if (listStack.length) closeLists();
    paragraph.push(line);
  }

  flushParagraph();
  closeLists();
  flushQuote();
  if (inCode) finishCode();

  const title = frontmatter.title || options.title || "";
  const author = frontmatter.author || "";
  const date = frontmatter.date || "";
  const documentClass = options.documentClass || "article";
  const fontSize = options.fontSize || "11pt";
  const margin = options.margin || "2.5cm";
  const engine = options.engine || "pdflatex";

  const preamble: string[] = [];
  preamble.push(`\\documentclass[${fontSize}]{${documentClass}}`);
  if (engine === "pdflatex") {
    preamble.push("\\usepackage[T1]{fontenc}", "\\usepackage[utf8]{inputenc}");
  }
  preamble.push(
    "\\usepackage{amsmath,amssymb,amsthm,mathtools}",
    "\\usepackage{graphicx}",
    "\\usepackage{booktabs}",
    "\\usepackage{tikz}"
  );

  if (documentClass !== "standalone") {
    preamble.push(`\\usepackage[margin=${margin}]{geometry}`);
  }
  preamble.push("\\usepackage[hidelinks]{hyperref}");
  preamble.push(
    "\\usetikzlibrary{arrows.meta,positioning,calc,decorations.pathreplacing,decorations.markings,patterns,shapes.geometric,angles,quotes,fit,backgrounds}"
  );

  const joinedBody = output.join("\n");
  if (/\\begin\{axis\}/.test(joinedBody)) {
    preamble.push("\\usepackage{pgfplots}", "\\pgfplotsset{compat=1.18}");
  }
  if (/\\begin\{circuitikz\}/.test(joinedBody)) preamble.push("\\usepackage{circuitikz}");
  if (/\\begin\{tikzcd\}/.test(joinedBody)) preamble.push("\\usepackage{tikz-cd}");
  if (/\\chemfig/.test(joinedBody)) preamble.push("\\usepackage{chemfig}");
  if (/\\begin\{lstlisting\}/.test(joinedBody)) preamble.push("\\usepackage{listings}");

  preamble.push(
    "\\newtheorem{theorem}{Theorem}",
    "\\newtheorem{lemma}[theorem]{Lemma}",
    "\\newtheorem{corollary}[theorem]{Corollary}",
    "\\newtheorem{definition}[theorem]{Definition}",
    "\\newtheorem{example}[theorem]{Example}"
  );

  if (options.extraPreamble?.trim()) preamble.push(options.extraPreamble.trim());

  if (title) preamble.push(`\\title{${inline(title)}}`);
  if (author) preamble.push(`\\author{${inline(author)}}`);
  if (date) preamble.push(`\\date{${inline(date)}}`);

  const document: string[] = [
    "% Generated by TeX Notes. Edit the .tex.md source, not this file.",
    ...preamble,
    "",
    "\\begin{document}",
  ];

  if (documentClass !== "standalone" && (title || author)) {
    document.push("\\maketitle", "");
  }

  document.push(joinedBody.trim(), "", "\\end{document}", "");
  return document.join("\n");
}
