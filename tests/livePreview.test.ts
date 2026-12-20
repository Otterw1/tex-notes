import { expect, mock, test } from "bun:test";
import { EditorState, StateField } from "@codemirror/state";

const editorInfoField = StateField.define<{ file: { path: string } } | null>({
  create: () => null,
  update: (value) => value,
});

let mathFinishes = 0;

mock.module("obsidian", () => {
  class MarkdownRenderChild {
    containerEl: unknown;
    constructor(containerEl: unknown) {
      this.containerEl = containerEl;
    }
  }
  class MarkdownPostProcessorContext {}
  class MarkdownView {}
  class FileSystemAdapter {}
  class Notice {
    constructor(_message?: string, _timeout?: number) {}
    hide(): void {}
  }
  return {
    editorInfoField,
    renderMath: () => ({}),
    finishRenderMath: () => {
      mathFinishes += 1;
    },
    MarkdownRenderChild,
    MarkdownPostProcessorContext,
    MarkdownView,
    FileSystemAdapter,
    Notice,
    Platform: { isDesktopApp: true },
    TFile: class {},
  };
});

const { buildLivePreviewDecorations } = await import("../src/render/livePreview");
const { renderMixedText } = await import("../src/render/latexText");

function makeState(doc: string, path = "note.tex.md", anchor = doc.length): EditorState {
  return EditorState.create({
    doc,
    selection: { anchor },
    extensions: [editorInfoField.init(() => ({ file: { path } }))],
  });
}

test("builds section and math block decorations without a view", () => {
  const state = makeState("\\section{Intro}\n\n\\begin{equation}\nx = 1\n\\end{equation}\n");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const decorations = buildLivePreviewDecorations(state, plugin);
  expect(decorations.size).toBe(2);
});

test("finalizes ordinary dollar math in mixed text", () => {
  mathFinishes = 0;
  const children: unknown[] = [];
  const parent = {
    appendChild: (child: unknown) => children.push(child),
    append: (child: unknown) => children.push(child),
  };

  renderMixedText(parent as never, "$x$");
  expect(children).toHaveLength(1);
  expect(mathFinishes).toBe(1);
});

test("renders section-sign math in mixed text", () => {
  mathFinishes = 0;
  const children: unknown[] = [];
  const parent = {
    appendChild: (child: unknown) => children.push(child),
    append: (child: unknown) => children.push(child),
  };

  renderMixedText(parent as never, "a §x§ b");
  expect(children).toEqual(["a ", {}, " b"]);
  expect(mathFinishes).toBe(1);
});

test("builds section-sign inline and display math decorations in Markdown", () => {
  const state = makeState("text §x^2§ here\n\n§§\ny = 1\n§§\n", "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  expect(buildLivePreviewDecorations(state, plugin).size).toBe(2);
});

test("does not decorate section math inside link URLs", () => {
  const doc = "[site](https://example.com/§bad§) and §good\\,x§\n";
  const state = makeState(doc, "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  const start = doc.indexOf("§good\\,x§");
  expect(ranges).toEqual([[start, start + "§good\\,x§".length]]);
});

test("does not decorate section math in reference definitions or wiki-link targets", () => {
  const doc = [
    "[site][ref] and [[Note §bad§]] and [link](https://example.com/a_(b)_§bad§)",
    "",
    "[ref]: https://example.com/§bad§",
    "> [quoted]: https://example.com/§bad§",
    "- [listed]: https://example.com/§bad§",
    "",
    "[[Note|§good\\,x§]]",
    "",
  ].join("\n");
  const state = makeState(doc, "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  const needle = "§good\\,x§";
  const start = doc.indexOf(needle);
  expect(ranges).toEqual([[start, start + needle.length]]);
});

test("does not decorate section math in Markdown autolinks", () => {
  const doc = "See <https://example.com/§bad§> and <https://example.com/§§worse§§>, then §good\\,x§.\n";
  const state = makeState(doc, "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  const needle = "§good\\,x§";
  const start = doc.indexOf(needle);
  expect(ranges).toEqual([[start, start + needle.length]]);
});

test("still decorates section math inside link labels and wiki aliases with autolink-like text", () => {
  const doc = "[<https://example.com/§label§>](https://example.com) and [[Note|<https://example.com/§alias§>]]\n";
  const state = makeState(doc, "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  const labelStart = doc.indexOf("§label§");
  const aliasStart = doc.indexOf("§alias§");
  expect(ranges).toEqual([
    [labelStart, labelStart + "§label§".length],
    [aliasStart, aliasStart + "§alias§".length],
  ]);
});

test("renders section math in mixed text without treating link targets as math", () => {
  mathFinishes = 0;
  const children: unknown[] = [];
  const parent = {
    appendChild: (child: unknown) => children.push(child),
    append: (child: unknown) => children.push(child),
  };

  renderMixedText(
    parent as never,
    "<https://example.com/§bad§>, [site][ref], [[Note §bad§]], and §good\\,x§"
  );
  expect(children).toEqual(["<https://example.com/§bad§>, [site][ref], [[Note §bad§]], and ", {}]);
  expect(mathFinishes).toBe(1);
});

test("a section sign in inline code does not hide later section math", () => {
  const doc = "`§` and §x§\n";
  const state = makeState(doc, "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  const start = doc.indexOf("§x§");
  expect(ranges).toEqual([[start, start + 3]]);
});

test("a section sign in dollar math does not hide later section math", () => {
  const doc = "$§x$ and §y§\n";
  const state = makeState(doc, "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  const start = doc.indexOf("§y§");
  expect(ranges).toEqual([[start, start + 3]]);
});

test("an unclosed code span does not start section math", () => {
  const doc = "`§ then §x§\n";
  const state = makeState(doc, "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  expect(buildLivePreviewDecorations(state, plugin).size).toBe(0);
});

test("an unmatched dollar does not hide later section math", () => {
  const doc = "costs $5 and §x§ today\n";
  const state = makeState(doc, "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  const start = doc.indexOf("§x§");
  expect(ranges).toEqual([[start, start + 3]]);
});

test("replaces a theorem block in a .tex.md live preview", () => {
  const doc = "\\begin{theorem}[Pythagoras]\n$a^2 + b^2 = c^2$\n\\end{theorem}\n\nAfter\n";
  const state = makeState(doc, "note.tex.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  expect(ranges).toEqual([[0, doc.indexOf("\n\nAfter")]]);
});

test("keeps trailing text after a theorem block in live preview", () => {
  const doc = "\\begin{theorem}One\\end{theorem} Done.\n\nAfter\n";
  const state = makeState(doc, "note.tex.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  expect(ranges).toEqual([[0, doc.indexOf("\n\nAfter")]]);
});

test("keeps theorem source visible when the cursor is in trailing text", () => {
  const doc = "\\begin{theorem}One\\end{theorem} Done.\n\nAfter\n";
  const state = makeState(doc, "note.tex.md", doc.indexOf("Done.") + 1);
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  expect(buildLivePreviewDecorations(state, plugin).size).toBe(0);
});

test("replaces a multi-paragraph theorem block in live preview", () => {
  const doc = "\\begin{proof}\nFirst paragraph.\n\nSecond paragraph.\n\\end{proof}\n\nAfter\n";
  const state = makeState(doc, "note.tex.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  expect(buildLivePreviewDecorations(state, plugin).size).toBe(1);
});

test("does not decorate theorem blocks outside .tex.md notes or inside code", () => {
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;
  const markdown = makeState("\\begin{theorem}One\\end{theorem}\n", "note.md");
  const fenced = makeState("```md\n\\begin{theorem}One\\end{theorem}\n```\n", "note.tex.md");
  const indented = makeState("    \\begin{theorem}One\\end{theorem}\n", "note.tex.md");
  const quoted = makeState("> \\begin{theorem}One\\end{theorem}\n", "note.tex.md");

  expect(buildLivePreviewDecorations(markdown, plugin).size).toBe(0);
  expect(buildLivePreviewDecorations(fenced, plugin).size).toBe(0);
  expect(buildLivePreviewDecorations(indented, plugin).size).toBe(0);
  expect(buildLivePreviewDecorations(quoted, plugin).size).toBe(0);
});

test("skips indented section commands that reading view treats as code", () => {
  const doc = "    \\section{Code}\n\\section{Real}\n";
  const state = makeState(doc, "note.tex.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const ranges: Array<[number, number]> = [];
  buildLivePreviewDecorations(state, plugin).between(0, doc.length, (from, to) => {
    ranges.push([from, to]);
  });
  const start = doc.indexOf("\\section{Real}");
  expect(ranges).toEqual([[start, start + "\\section{Real}".length]]);
});

test("does not decorate section-sign math inside a code fence", () => {
  const state = makeState("```md\n§x§\n```\n", "note.md");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: false, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  expect(buildLivePreviewDecorations(state, plugin).size).toBe(0);
});

test("does not decorate a tikz block that is inside a code fence", () => {
  const state = makeState("```md\n```tikz\n\\draw (0,0) -- (1,1);\n```\n```\n");
  const plugin = {
    settings: { livePreviewLatex: true, renderTikz: true, invertTikzInDarkMode: false },
    renderer: {},
  } as never;

  const decorations = buildLivePreviewDecorations(state, plugin);
  expect(decorations.size).toBe(0);
});
