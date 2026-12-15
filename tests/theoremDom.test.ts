import { afterAll, expect, mock, test } from "bun:test";
import { EditorState, StateField } from "@codemirror/state";
import { findSoleTheoremBlock } from "../src/render/environments";
import { installTestDom, removeTestDom, type TestElement } from "./domHarness";

const document = installTestDom();
const mathCalls: Array<{ source: string; display: boolean }> = [];

const editorInfoField = StateField.define<{ file: { path: string } } | null>({
  create: () => null,
  update: (value) => value,
});

mock.module("obsidian", () => ({
  renderMath: (source: string, display: boolean) => {
    mathCalls.push({ source, display });
    return document.createTextNode(`[math:${source}]`);
  },
  finishRenderMath: () => {},
  MarkdownPostProcessorContext: class {},
  editorInfoField,
  MarkdownView: class {},
  MarkdownRenderChild: class {},
  FileSystemAdapter: class {},
  Platform: { isDesktopApp: true },
  App: class {},
}));

const { createTheoremElement } = await import("../src/render/theorem");
const { createTexPostProcessor, processTheoremSection } = await import("../src/render/postProcessor");
const { buildLivePreviewDecorations } = await import("../src/render/livePreview");

afterAll(() => removeTestDom());

function element(): TestElement {
  return document.createElement("div");
}

function paragraph(text: string): TestElement {
  const p = document.createElement("p");
  p.textContent = text;
  return p;
}

test("uses an optional proof title as the proof heading", () => {
  const block = findSoleTheoremBlock("\\begin{proof}[Proof of the converse]\nText\n\\end{proof}")!;
  const rendered = createTheoremElement(block, null);

  expect(rendered.className).toContain("tex-notes-theorem-proof");
  expect(rendered.children[0].textContent).toBe("Proof of the converse.");
  expect(rendered.children[1].textContent).toContain("Text");
});

test("renders a numbered theorem with its optional title", () => {
  const block = findSoleTheoremBlock("\\begin{theorem}[Pythagoras]\n$a^2+b^2=c^2$\n\\end{theorem}")!;
  const rendered = createTheoremElement(block, 1);

  expect(rendered.className).toContain("tex-notes-theorem-theorem");
  expect(rendered.children[0].textContent).toBe("Theorem 1 (Pythagoras).");
  expect(rendered.children[1].textContent).toBe("[math:a^2+b^2=c^2]");
});

test("renders a numbered definition with its optional title", () => {
  const block = findSoleTheoremBlock("\\begin{definition}[Even number]\nText\n\\end{definition}")!;
  const rendered = createTheoremElement(block, 2);

  expect(rendered.children[0].textContent).toBe("Definition 2 (Even number).");
});

test("renders an abstract title without a period", () => {
  const block = findSoleTheoremBlock("\\begin{abstract}[Summary]\nText\n\\end{abstract}")!;
  const rendered = createTheoremElement(block, null);

  expect(rendered.children[0].textContent).toBe("Abstract (Summary)");
});

test("renders a multi-paragraph theorem body as separate paragraphs", () => {
  const block = findSoleTheoremBlock("\\begin{proof}\nFirst paragraph.\n\nSecond paragraph.\n\\end{proof}")!;
  const rendered = createTheoremElement(block, null);
  const body = rendered.children[1];

  expect(body.querySelectorAll("p").map((p) => p.textContent)).toEqual([
    "First paragraph.",
    "Second paragraph.",
  ]);
});

test("renders display math environments inside a theorem body", () => {
  mathCalls.length = 0;
  const block = findSoleTheoremBlock(
    "\\begin{theorem}\nBefore\n\n\\begin{equation}\nx = 1\n\\end{equation}\n\nAfter\n\\end{theorem}"
  )!;
  const rendered = createTheoremElement(block, 2);
  const body = rendered.children[1];
  const math = body.children.find((child) => child.classList.contains("tex-notes-theorem-math"));

  expect(math?.textContent).toBe("[math:x = 1]");
  expect(body.querySelectorAll("p").map((p) => p.textContent)).toEqual(["Before", "After"]);
  expect(mathCalls).toEqual([{ source: "x = 1", display: true }]);
});

test("renders a reading-view section and preserves trailing text", () => {
  const note = "\\begin{theorem}[First]\nOne\n\\end{theorem} Done.";
  const root = element();
  root.appendChild(paragraph(note));

  processTheoremSection(root, {
    note,
    sourcePath: "reading-render.tex.md",
    lineStart: 0,
    lineEnd: 2,
  });

  expect(root.children).toHaveLength(2);
  expect(root.children[0].children[0].textContent).toBe("Theorem 1 (First).");
  expect(root.children[0].children[1].textContent).toContain("One");
  expect(root.children[1].textContent).toBe("Done.");
});

test("replaces a theorem paragraph after a heading and keeps the heading and trailing text", () => {
  const note = "\\section{Intro}\n\\begin{theorem}One\\end{theorem} Done.";
  const root = element();
  root.append(paragraph("\\section{Intro}"), paragraph("\\begin{theorem}One\\end{theorem} Done."));

  processTheoremSection(root, {
    note,
    sourcePath: "reading-paragraph.tex.md",
    lineStart: 0,
    lineEnd: 1,
  });

  expect(root.children).toHaveLength(3);
  expect(root.children[0].textContent).toBe("\\section{Intro}");
  expect(root.children[1].children[0].textContent).toBe("Theorem 1.");
  expect(root.children[2].textContent).toBe("Done.");
});

test("renders a multi-paragraph proof in its first section and hides the continuation", () => {
  const note = "\\begin{proof}\nFirst paragraph.\n\nSecond paragraph.\n\\end{proof}\n\nAfter";
  const first = element();
  first.appendChild(paragraph("\\begin{proof}\nFirst paragraph."));

  processTheoremSection(first, {
    note,
    sourcePath: "reading-continuation.tex.md",
    lineStart: 0,
    lineEnd: 1,
  });

  expect(first.children[0].children[1].querySelectorAll("p").map((p) => p.textContent)).toEqual([
    "First paragraph.",
    "Second paragraph.",
  ]);

  const continuation = element();
  continuation.appendChild(paragraph("Second paragraph."));
  processTheoremSection(continuation, {
    note,
    sourcePath: "reading-continuation.tex.md",
    lineStart: 3,
    lineEnd: 3,
  });

  expect(continuation.children).toHaveLength(0);
  expect(continuation.classList.contains("tex-notes-theorem-continuation")).toBe(true);
  expect(continuation.style.display).toBe("none");
});

test("does not replace theorem source in a plain .md note", () => {
  const note = "\\begin{theorem}One\\end{theorem}";
  const root = element();
  root.appendChild(paragraph(note));

  createTexPostProcessor({} as never)(root, {
    sourcePath: "plain-note.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.children[0].className).not.toContain("tex-notes-theorem");
  expect(root.children[0].textContent).toBe(note);
});

test("runs text-node passes in the full postprocessor", () => {
  const note = "A \\textbf{bold} sentence.";
  const root = element();
  root.appendChild(paragraph(note));

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-text-passes.tex.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.querySelector("strong")?.textContent).toBe("bold");
});

test("preserves inline section-math escapes from source in reading view", () => {
  const note = "Costs §\\{a\\} + \\{b\\}§ and §a\\,b§.";
  const root = element();
  root.appendChild(paragraph("Costs §{a} + {b}§ and §a,b§."));
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-escapes.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("Costs [math:\\{a\\} + \\{b\\}] and [math:a\\,b].");
  expect(mathCalls).toEqual([
    { source: "\\{a\\} + \\{b\\}", display: false },
    { source: "a\\,b", display: false },
  ]);
});

test("renders source-backed inline section math in a reading-view heading", () => {
  const note = "\\section{Set §\\{x\\}§}";
  const root = element();
  root.appendChild(paragraph("\\section{Set §{x}§}"));
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-heading-escapes.tex.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  const heading = root.children[0];
  expect(heading.tagName).toBe("H1");
  expect(heading.className).toContain("tex-notes-rendered-heading");
  expect(heading.textContent).toBe("Set [math:\\{x\\}]");
  expect(mathCalls).toEqual([{ source: "\\{x\\}", display: false }]);
});

test("renders section math split by Markdown formatting from source", () => {
  const note = "§a*b*c§ and §d\\,e§.";
  const root = element();
  const p = element();
  p.appendChild(document.createTextNode("§a"));
  const emphasis = document.createElement("em");
  emphasis.textContent = "b";
  p.appendChild(emphasis);
  p.appendChild(document.createTextNode("c§ and §d,e§."));
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-split.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("[math:a*b*c] and [math:d\\,e].");
  expect(p.querySelectorAll("em")).toHaveLength(0);
  expect(mathCalls).toEqual([
    { source: "a*b*c", display: false },
    { source: "d\\,e", display: false },
  ]);
});

test("skips source ranges that are not rendered text", () => {
  const note = "[site](https://example.com/§bad§) and §good\\,x§.";
  const root = element();
  const p = element();
  const link = document.createElement("a");
  link.textContent = "site";
  p.appendChild(link);
  p.appendChild(document.createTextNode(" and §good,x§."));
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-link.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("site and [math:good\\,x].");
  expect(link.textContent).toBe("site");
  expect(mathCalls).toEqual([{ source: "good\\,x", display: false }]);
});

test("renders the real formula when a wiki-link target has the same text", () => {
  const note = "[[Note §x§]] and §x§.";
  const root = element();
  const p = element();
  const link = document.createElement("a");
  link.textContent = "Note §x§";
  p.appendChild(link);
  p.appendChild(document.createTextNode(" and §x§."));
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-wiki-duplicate.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("Note §x§ and [math:x].");
  expect(mathCalls).toEqual([{ source: "x", display: false }]);
});

test("renders section math when Markdown decodes HTML entities", () => {
  const note = "§a &amp; b§.";
  const root = element();
  root.appendChild(paragraph("§a & b§."));
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-entities.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("[math:a & b].");
  expect(mathCalls).toEqual([{ source: "a & b", display: false }]);
});

test("renders section math in an inline link label from source", () => {
  const note = "[§x§](https://example.com).";
  const root = element();
  const p = element();
  const link = document.createElement("a");
  link.textContent = "§x§";
  p.appendChild(link);
  p.appendChild(document.createTextNode("."));
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-link-label.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("[math:x].");
  expect(mathCalls).toEqual([{ source: "x", display: false }]);
});

test("keeps wiki-link targets out of reading-view section math", () => {
  const note = "[[Note §bad§]] and [[Note|§good\\,x§]].";
  const root = element();
  const p = element();
  const targetLink = document.createElement("a");
  targetLink.textContent = "Note §bad§";
  const aliasLink = document.createElement("a");
  aliasLink.textContent = "§good,x§";
  p.appendChild(targetLink);
  p.appendChild(document.createTextNode(" and "));
  p.appendChild(aliasLink);
  p.appendChild(document.createTextNode("."));
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-wiki.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("Note §bad§ and [math:good\\,x].");
  expect(mathCalls).toEqual([{ source: "good\\,x", display: false }]);
});

test("keeps Markdown autolink targets out of reading-view section math", () => {
  const note = "<https://example.com/§x§> and §x§ and <https://example.com/§bad§>.";
  const root = element();
  const p = element();
  const duplicate = document.createElement("a");
  duplicate.textContent = "https://example.com/§x§";
  const literal = document.createElement("a");
  literal.textContent = "https://example.com/§bad§";
  p.appendChild(duplicate);
  p.appendChild(document.createTextNode(" and §x§ and "));
  p.appendChild(literal);
  p.appendChild(document.createTextNode("."));
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-autolink.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe(
    "https://example.com/§x§ and [math:x] and https://example.com/§bad§."
  );
  expect(duplicate.textContent).toBe("https://example.com/§x§");
  expect(literal.textContent).toBe("https://example.com/§bad§");
  expect(mathCalls).toEqual([{ source: "x", display: false }]);
});

test("matches a link-label formula to its label, not a duplicate autolink target", () => {
  const note = "<https://example.com/§x§> and [§x§](https://example.com).";
  const root = element();
  const p = element();
  const autolink = document.createElement("a");
  autolink.textContent = "https://example.com/§x§";
  const label = document.createElement("a");
  label.textContent = "§x§";
  p.appendChild(autolink);
  p.appendChild(document.createTextNode(" and "));
  p.appendChild(label);
  p.appendChild(document.createTextNode("."));
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-autolink-collision.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("https://example.com/§x§ and [math:x].");
  expect(autolink.textContent).toBe("https://example.com/§x§");
  expect(label.textContent).toBe("[math:x]");
  expect(mathCalls).toEqual([{ source: "x", display: false }]);
});

test("renders section math inside a link label that looks like an autolink", () => {
  const note = "[<https://example.com/§label§>](https://example.com)";
  const root = element();
  const p = element();
  const link = document.createElement("a");
  link.textContent = "<https://example.com/§label§>";
  p.appendChild(link);
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-autolink-label.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 0 }),
  } as never);

  expect(root.textContent).toBe("<https://example.com/[math:label]>");
  expect(link.textContent).toBe("<https://example.com/[math:label]>");
  expect(mathCalls).toEqual([{ source: "label", display: false }]);
});

test("keeps link targets out of theorem-body section math", () => {
  mathCalls.length = 0;
  const block = findSoleTheoremBlock(
    "\\begin{theorem}\nSee <https://example.com/§auto§>, [site][ref] and [[Note §bad§|alias]], then §good\\,x§.\n\n[ref]: https://example.com/§bad§\n\\end{theorem}"
  )!;
  const rendered = createTheoremElement(block, 1);

  expect(rendered.textContent).toContain("<https://example.com/§auto§>");
  expect(rendered.textContent).toContain("[site][ref]");
  expect(rendered.textContent).toContain("[[Note §bad§|alias]]");
  expect(rendered.textContent).toContain("[ref]: https://example.com/§bad§");
  expect(rendered.textContent).toContain("[math:good\\,x]");
  expect(mathCalls).toEqual([{ source: "good\\,x", display: false }]);
});

test("does not render wiki-link targets without section info", () => {
  const root = element();
  const p = element();
  const link = document.createElement("a");
  link.textContent = "Note §bad§";
  p.appendChild(link);
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-fallback-wiki.md",
    getSectionInfo: () => null,
  } as never);

  expect(root.textContent).toBe("Note §bad§");
  expect(mathCalls).toEqual([]);
});

test("does not render Markdown autolinks without section info", () => {
  const root = element();
  const p = element();
  const link = document.createElement("a");
  link.textContent = "https://example.com/§bad§";
  p.appendChild(link);
  root.appendChild(p);
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-fallback-autolink.md",
    getSectionInfo: () => null,
  } as never);

  expect(root.textContent).toBe("https://example.com/§bad§");
  expect(mathCalls).toEqual([]);
});

test("falls back to rendered text for inline section math without section info", () => {
  const root = element();
  root.appendChild(paragraph("Inline §x^2§ math."));
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-fallback.md",
    getSectionInfo: () => null,
  } as never);

  expect(root.textContent).toBe("Inline [math:x^2] math.");
  expect(mathCalls).toEqual([{ source: "x^2", display: false }]);
});

test("renders a display section-math block in reading view", () => {
  const note = "§§\n\\begin{aligned}\nx &= 1\n\\end{aligned}\n§§";
  const root = element();
  root.appendChild(paragraph(note));
  mathCalls.length = 0;

  createTexPostProcessor({} as never)(root, {
    sourcePath: "reading-section-display.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 4 }),
  } as never);

  expect(root.children[0].className).toContain("tex-notes-section-math-display");
  expect(mathCalls).toEqual([
    { source: "\\begin{aligned}\nx &= 1\n\\end{aligned}", display: true },
  ]);
});

test("drives a titled multi-paragraph proof with display math through the full postprocessor", () => {
  const note = [
    "\\begin{proof}[Proof of the converse]",
    "First paragraph.",
    "",
    "\\begin{equation}",
    "x = 1",
    "\\end{equation}",
    "",
    "Second paragraph.",
    "\\end{proof} Done.",
  ].join("\n");
  const first = element();
  first.appendChild(paragraph("\\begin{proof}[Proof of the converse]\nFirst paragraph."));
  const post = createTexPostProcessor({} as never);
  const context = (lineStart: number, lineEnd: number) => ({
    sourcePath: "reading-proof-integration.tex.md",
    getSectionInfo: () => ({ text: note, lineStart, lineEnd }),
  });
  mathCalls.length = 0;

  post(first, context(0, 1) as never);
  const theorem = first.children[0];
  expect(theorem.children[0].textContent).toBe("Proof of the converse.");
  expect(theorem.children[1].querySelectorAll("p").map((p) => p.textContent)).toEqual([
    "First paragraph.",
    "Second paragraph.",
  ]);
  expect(theorem.children[1].children.some((child) => child.classList.contains("tex-notes-theorem-math"))).toBe(true);
  expect(mathCalls).toEqual([{ source: "x = 1", display: true }]);

  const equationSection = element();
  equationSection.appendChild(paragraph("\\begin{equation}\nx = 1\n\\end{equation}"));
  post(equationSection, context(3, 5) as never);
  expect(equationSection.children).toHaveLength(0);
  expect(equationSection.classList.contains("tex-notes-theorem-continuation")).toBe(true);

  const ending = element();
  ending.appendChild(paragraph("Second paragraph.\n\\end{proof} Done."));
  post(ending, context(7, 8) as never);
  expect(ending.children).toHaveLength(1);
  expect(ending.children[0].textContent).toBe("Done.");
});

test("drives the full .tex.md postprocessor through heading, theorem and trailing text", () => {
  const note = "\\section{Integration}\n\\begin{theorem}[First]\nOne\n\\end{theorem} Done.";
  const root = element();
  root.append(paragraph("\\section{Integration}"), paragraph("\\begin{theorem}[First]\nOne\n\\end{theorem} Done."));

  const context = {
    sourcePath: "reading-integration.tex.md",
    getSectionInfo: () => ({ text: note, lineStart: 0, lineEnd: 3 }),
  };
  createTexPostProcessor({} as never)(root, context as never);

  expect(root.children).toHaveLength(3);
  expect(root.children[0].className).toContain("tex-notes-rendered-heading");
  expect(root.children[0].textContent).toBe("Integration");
  expect(root.children[1].children[0].textContent).toBe("Theorem 1 (First).");
  expect(root.children[2].textContent).toBe("Done.");
});

test("drives continuation hiding through the full .tex.md postprocessor", () => {
  const note = "\\begin{proof}\nFirst paragraph.\n\nSecond paragraph.\n\\end{proof}";
  const first = element();
  first.appendChild(paragraph("\\begin{proof}\nFirst paragraph."));
  const context = (lineStart: number, lineEnd: number) => ({
    sourcePath: "reading-integration-continuation.tex.md",
    getSectionInfo: () => ({ text: note, lineStart, lineEnd }),
  });
  const post = createTexPostProcessor({} as never);

  post(first, context(0, 1) as never);
  expect(first.children[0].children[1].querySelectorAll("p").map((p) => p.textContent)).toEqual([
    "First paragraph.",
    "Second paragraph.",
  ]);

  const continuation = element();
  continuation.appendChild(paragraph("Second paragraph."));
  post(continuation, context(3, 3) as never);

  expect(continuation.children).toHaveLength(0);
  expect(continuation.classList.contains("tex-notes-theorem-continuation")).toBe(true);
  expect(continuation.style.display).toBe("none");
});

test("numbers successive reading-view theorem sections", () => {
  const note = "\\begin{theorem}One\\end{theorem}\n\n\\begin{theorem}Two\\end{theorem}";
  const first = element();
  processTheoremSection(first, {
    note,
    sourcePath: "reading-numbering.tex.md",
    lineStart: 0,
    lineEnd: 0,
  });

  const second = element();
  processTheoremSection(second, {
    note,
    sourcePath: "reading-numbering.tex.md",
    lineStart: 2,
    lineEnd: 2,
  });

  expect(first.children[0].children[0].textContent).toBe("Theorem 1.");
  expect(second.children[0].children[0].textContent).toBe("Theorem 2.");
});

const exampleNote = (
  await Bun.file(`${import.meta.dir}/../examples/theorem-environments.tex.md`).text()
).replace(/\r\n?/g, "\n");

interface ReadingSection {
  lineStart: number;
  lineEnd: number;
  source: string;
}

interface RenderedSection {
  section: ReadingSection;
  root: TestElement;
}

/** Split the example note at the blank-line boundaries Obsidian uses for these sections. */
function readingSections(source: string): ReadingSection[] {
  const lines = source.split("\n");
  let firstLine = 0;
  if (lines[0]?.trim() === "---") {
    const close = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (close > 0) firstLine = close + 1;
  }

  const sections: ReadingSection[] = [];
  let start = -1;
  for (let line = firstLine; line < lines.length; line += 1) {
    if (lines[line].trim() === "") {
      if (start !== -1) {
        sections.push({ lineStart: start, lineEnd: line - 1, source: lines.slice(start, line).join("\n") });
        start = -1;
      }
    } else if (start === -1) {
      start = line;
    }
  }
  if (start !== -1) {
    sections.push({ lineStart: start, lineEnd: lines.length - 1, source: lines.slice(start).join("\n") });
  }
  return sections;
}

function renderReadingView(sourcePath: string): RenderedSection[] {
  const post = createTexPostProcessor({} as never);
  return readingSections(exampleNote).map((section) => {
    const root = element();
    root.appendChild(paragraph(section.source));
    post(root as never, {
      sourcePath,
      getSectionInfo: () => ({ text: exampleNote, lineStart: section.lineStart, lineEnd: section.lineEnd }),
    } as never);
    return { section, root };
  });
}

function sectionRoot(rendered: RenderedSection[], prefix: string): TestElement {
  const match = rendered.find((entry) => entry.section.source.startsWith(prefix));
  if (!match) throw new Error(`No example section starts with ${JSON.stringify(prefix)}.`);
  return match.root;
}

interface PreviewTheorem {
  from: number;
  to: number;
  block: boolean;
  element: TestElement;
}

/** Pull the real theorem widgets out of the live-preview decoration set and render them. */
function livePreviewTheorems(): PreviewTheorem[] {
  const state = EditorState.create({
    doc: exampleNote,
    selection: { anchor: exampleNote.length },
    extensions: [editorInfoField.init(() => ({ file: { path: "examples/theorem-environments.tex.md" } }))],
  });
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;
  const found: PreviewTheorem[] = [];

  buildLivePreviewDecorations(state, plugin).between(0, exampleNote.length, (from, to, decoration) => {
    const spec = decoration.spec as { widget?: { toDOM?: () => TestElement }; block?: boolean } | undefined;
    const widget = spec?.widget;
    if (!widget?.toDOM) return;
    const element = widget.toDOM();
    if (element.classList.contains("tex-notes-theorem")) {
      found.push({ from, to, block: spec?.block === true, element });
    }
  });

  return found;
}

function displayMathSources(): string[] {
  return mathCalls.filter((call) => call.display).map((call) => call.source);
}

function bodyTags(element: TestElement): string[] {
  return element.children[1].children.map((child) => child.tagName);
}

function bodyParagraphs(element: TestElement): string[] {
  return element.children[1].querySelectorAll("p").map((paragraph) => paragraph.textContent);
}

function titleText(element: TestElement): string | null {
  return element.children[0].querySelector(".tex-notes-theorem-title")?.textContent ?? null;
}

test("runs the example note through the reading-view postprocessor", () => {
  mathCalls.length = 0;
  const sections = renderReadingView("example-theorem-reading.tex.md");

  expect(sections.flatMap(({ root }) => root.querySelectorAll(".tex-notes-theorem"))).toHaveLength(5);

  const abstractRoot = sectionRoot(sections, "\\begin{abstract}");
  expect(abstractRoot.children).toHaveLength(1);
  const abstract = abstractRoot.children[0];
  expect(abstract.className).toContain("tex-notes-theorem-abstract");
  expect(abstract.children[0].className).toContain("tex-notes-theorem-header");
  expect(abstract.children[1].className).toContain("tex-notes-theorem-body");
  expect(abstract.children[0].textContent).toBe("Abstract (Summary)");
  expect(titleText(abstract)).toBe("Summary");
  expect(bodyTags(abstract)).toEqual(["P"]);
  expect(abstract.children[1].textContent).toContain("This example exercises the four requested environments");
  expect(abstract.textContent).not.toContain("\\begin{abstract}");

  const theoremRoot = sectionRoot(sections, "\\begin{theorem}[Pythagoras]");
  expect(theoremRoot.children).toHaveLength(2);
  const theorem = theoremRoot.children[0];
  expect(theorem.className).toContain("tex-notes-theorem-theorem");
  expect(theorem.children[0].className).toContain("tex-notes-theorem-header");
  expect(theorem.children[1].className).toContain("tex-notes-theorem-body");
  expect(theorem.children[0].textContent).toBe("Theorem 1 (Pythagoras).");
  expect(titleText(theorem)).toBe("Pythagoras");
  expect(bodyTags(theorem)).toEqual(["P", "DIV"]);
  expect(bodyParagraphs(theorem)).toEqual([
    "In a right triangle with legs [math:a] and [math:b] and hypotenuse [math:c],",
  ]);
  expect(theorem.children[1].querySelectorAll(".tex-notes-theorem-math").map((math) => math.textContent)).toEqual([
    "[math:a^2 + b^2 = c^2.]",
  ]);
  expect(theorem.textContent).not.toContain("\\begin{theorem}");
  expect(theorem.textContent).not.toContain("\\begin{equation}");
  expect(theoremRoot.children[1].className).toBe("tex-notes-theorem-tail");
  expect(theoremRoot.children[1].textContent).toBe("This sentence follows the theorem on the same line.");

  const proofRoot = sectionRoot(sections, "\\begin{proof}[Proof of the theorem]");
  expect(proofRoot.children).toHaveLength(1);
  const proof = proofRoot.children[0];
  expect(proof.className).toContain("tex-notes-theorem-proof");
  expect(proof.children[0].className).toContain("tex-notes-theorem-header");
  expect(proof.children[1].className).toContain("tex-notes-theorem-body");
  expect(proof.children[0].textContent).toBe("Proof of the theorem.");
  expect(titleText(proof)).toBeNull();
  expect(bodyTags(proof)).toEqual(["P", "P", "DIV", "P", "P"]);
  expect(bodyParagraphs(proof)).toEqual([
    "Draw the altitude to the hypotenuse. The two smaller triangles are both\nsimilar to the original triangle.",
    "Comparing the ratios of their sides gives",
    "and the same argument for the other leg gives the identity.",
    "Therefore [math:a^2 + b^2 = c^2].",
  ]);
  expect(proof.children[1].querySelectorAll(".tex-notes-theorem-math")).toHaveLength(1);
  expect(proof.textContent).toContain("Comparing the ratios of their sides gives");
  expect(proof.textContent).toContain("Therefore [math:a^2 + b^2 = c^2].");
  expect(proof.textContent).not.toContain("\\begin{proof}");
  expect(proof.textContent).not.toContain("\\begin{equation}");

  const definitionRoot = sectionRoot(sections, "\\begin{definition}[Even number]");
  expect(definitionRoot.children).toHaveLength(1);
  const definition = definitionRoot.children[0];
  expect(definition.children[0].className).toContain("tex-notes-theorem-header");
  expect(definition.children[1].className).toContain("tex-notes-theorem-body");
  expect(definition.children[0].textContent).toBe("Definition 2 (Even number).");
  expect(titleText(definition)).toBe("Even number");
  expect(bodyTags(definition)).toEqual(["P"]);
  expect(definition.children[1].textContent).toContain("is even when");
  expect(definition.textContent).not.toContain("\\begin{definition}");

  const thirdRoot = sectionRoot(sections, "\\begin{theorem}\nThe definition above");
  expect(thirdRoot.children).toHaveLength(1);
  const third = thirdRoot.children[0];
  expect(third.children[0].className).toContain("tex-notes-theorem-header");
  expect(third.children[1].className).toContain("tex-notes-theorem-body");
  expect(third.children[0].textContent).toBe("Theorem 3.");
  expect(titleText(third)).toBeNull();
  expect(bodyTags(third)).toEqual(["P"]);
  expect(third.children[1].textContent).toContain(
    "The definition above and this theorem should be numbered 2 and 3"
  );
  expect(third.textContent).not.toContain("\\begin{theorem}");

  for (const prefix of ["Comparing the ratios of their sides gives", "Therefore $a^2 + b^2 = c^2$."]) {
    const continuation = sectionRoot(sections, prefix);
    expect(continuation.children).toHaveLength(0);
    expect(continuation.classList.contains("tex-notes-theorem-continuation")).toBe(true);
    expect(continuation.style.display).toBe("none");
  }

  const firstHeading = sectionRoot(sections, "\\section{Theorem environments}");
  expect(firstHeading.children).toHaveLength(1);
  expect(firstHeading.children[0].className).toContain("tex-notes-rendered-heading");
  expect(firstHeading.children[0].textContent).toBe("Theorem environments");

  const secondHeading = sectionRoot(sections, "\\section{Second numbered block}");
  expect(secondHeading.children).toHaveLength(1);
  expect(secondHeading.children[0].textContent).toBe("Second numbered block");

  const intro = sectionRoot(sections, "Put the cursor outside a block");
  expect(intro.children).toHaveLength(1);
  expect(intro.children[0].textContent).toContain(
    "Put the cursor outside a block to see it rendered in live preview"
  );

  const closing = sectionRoot(sections, "The proof and abstract should have no number.");
  expect(closing.children).toHaveLength(1);
  expect(closing.children[0].textContent).toContain("deliberate checks for all three surfaces");

  expect(displayMathSources()).toEqual([
    "a^2 + b^2 = c^2.",
    "\\frac{a}{c} = \\frac{c - a'}{a},",
  ]);
});

test("renders the example note's live-preview theorem widgets", () => {
  mathCalls.length = 0;
  const preview = livePreviewTheorems();
  expect(preview).toHaveLength(5);
  expect(preview.map((item) => item.block)).toEqual([true, true, true, true, true]);

  expect(preview.map((item) => item.element.children[0].textContent)).toEqual([
    "Abstract (Summary)",
    "Theorem 1 (Pythagoras).",
    "Proof of the theorem.",
    "Definition 2 (Even number).",
    "Theorem 3.",
  ]);

  const [abstract, theorem, proof, definition, third] = preview.map((item) => item.element);
  expect([abstract, theorem, proof, definition, third].map((element) => element.children.length)).toEqual([
    2, 3, 2, 2, 2,
  ]);
  expect(
    [abstract, theorem, proof, definition, third].every(
      (element) =>
        element.children[0].classList.contains("tex-notes-theorem-header") &&
        element.children[1].classList.contains("tex-notes-theorem-body")
    )
  ).toBe(true);
  expect(
    [abstract, theorem, proof, definition, third].map((element) => titleText(element))
  ).toEqual(["Summary", "Pythagoras", null, "Even number", null]);
  expect([abstract, theorem, proof, definition, third].map((element) => bodyTags(element))).toEqual([
    ["P"],
    ["P", "DIV"],
    ["P", "P", "DIV", "P", "P"],
    ["P"],
    ["P"],
  ]);
  expect(bodyParagraphs(theorem)).toEqual([
    "In a right triangle with legs [math:a] and [math:b] and hypotenuse [math:c],",
  ]);
  expect(bodyParagraphs(proof)).toEqual([
    "Draw the altitude to the hypotenuse. The two smaller triangles are both\nsimilar to the original triangle.",
    "Comparing the ratios of their sides gives",
    "and the same argument for the other leg gives the identity.",
    "Therefore [math:a^2 + b^2 = c^2].",
  ]);
  expect(abstract.className).toContain("tex-notes-theorem-abstract");
  expect(abstract.children[1].textContent).toContain("This example exercises the four requested environments");
  expect(abstract.textContent).not.toContain("\\begin{abstract}");
  expect(theorem.className).toContain("tex-notes-theorem-theorem");
  expect(theorem.children[1].querySelectorAll(".tex-notes-theorem-math")).toHaveLength(1);
  expect(theorem.textContent).not.toContain("\\begin{theorem}");
  expect(theorem.textContent).not.toContain("\\begin{equation}");
  expect(theorem.children[2].className).toBe("tex-notes-theorem-tail");
  expect(theorem.children[2].textContent).toBe("This sentence follows the theorem on the same line.");
  expect(proof.className).toContain("tex-notes-theorem-proof");
  expect(proof.children[1].querySelectorAll(".tex-notes-theorem-math")).toHaveLength(1);
  expect(proof.textContent).toContain("Therefore [math:a^2 + b^2 = c^2].");
  expect(proof.textContent).not.toContain("\\begin{proof}");
  expect(proof.textContent).not.toContain("\\begin{equation}");
  expect(definition.children[1].textContent).toContain("is even when");
  expect(definition.textContent).not.toContain("\\begin{definition}");
  expect(third.children[1].textContent).toContain(
    "The definition above and this theorem should be numbered 2 and 3"
  );
  expect(third.textContent).not.toContain("\\begin{theorem}");

  const ranges = [
    { starts: "\\begin{abstract}", ends: "\\end{abstract}" },
    { starts: "\\begin{theorem}[Pythagoras]", ends: "This sentence follows the theorem on the same line." },
    { starts: "\\begin{proof}[Proof of the theorem]", ends: "\\end{proof}" },
    { starts: "\\begin{definition}[Even number]", ends: "\\end{definition}" },
    { starts: "\\begin{theorem}\nThe definition above", ends: "\\end{theorem}" },
  ];
  for (const [index, item] of preview.entries()) {
    const source = exampleNote.slice(item.from, item.to);
    expect(source.startsWith(ranges[index].starts)).toBe(true);
    expect(source.endsWith(ranges[index].ends)).toBe(true);
  }
  expect(exampleNote.slice(preview[1].from, preview[1].to)).toContain(
    "\\end{theorem} This sentence follows the theorem on the same line."
  );

  const proofSource = exampleNote.slice(preview[2].from, preview[2].to);
  expect(proofSource).toContain("\n\nComparing the ratios");

  expect(displayMathSources()).toEqual([
    "a^2 + b^2 = c^2.",
    "\\frac{a}{c} = \\frac{c - a'}{a},",
  ]);
});
