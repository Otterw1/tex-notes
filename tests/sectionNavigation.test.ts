import { expect, test } from "bun:test";
import {
  findSectionHeadings,
  isTexNotePath,
  moveToSection,
  openSectionPickerWith,
  revealSectionHeading,
  type SectionFile,
  type SectionHeading,
  type SectionPickerHost,
} from "../src/notes/sectionNavigation";

const introHeading: SectionHeading = { command: "section", level: 1, title: "Intro", line: 5 };

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function makeView(mode: "source" | "preview", path = "Notes/Waves.tex.md") {
  const calls: {
    setState: Array<{ state: unknown; result: unknown }>;
    setCursor: unknown[];
    scroll: Array<{ range: unknown; center: boolean }>;
    focus: number;
  } = {
    setState: [],
    setCursor: [],
    scroll: [],
    focus: 0,
  };
  const file: SectionFile = { path };
  const view = {
    file,
    getMode: () => mode,
    getState: () => ({ file: path, mode, source: false }),
    setState: async (state: unknown, result: { history: boolean }) => {
      calls.setState.push({ state, result });
    },
    editor: {
      getValue: () => "\\section{Intro}\n\\subsection{Next}",
      setCursor: (position: unknown) => calls.setCursor.push(position),
      scrollIntoView: (range: unknown, center: boolean) => calls.scroll.push({ range, center }),
      focus: () => {
        calls.focus += 1;
      },
    },
  };
  return { view, calls, file };
}

test("finds every section command with its level, title and line", () => {
  const note = [
    "\\part{Part}",
    "\\chapter{Chapter}",
    "\\section{Introduction}",
    "\\subsection[Short]{Long title} \\label{sec:long}",
    "\\subsubsection*{Deep}",
    "\\paragraph{Paragraph}",
    "\\subparagraph{Subparagraph}",
  ].join("\n");

  expect(findSectionHeadings(note)).toEqual([
    { command: "part", level: 1, title: "Part", line: 0 },
    { command: "chapter", level: 1, title: "Chapter", line: 1 },
    { command: "section", level: 1, title: "Introduction", line: 2 },
    { command: "subsection", level: 2, title: "Long title", line: 3 },
    { command: "subsubsection", level: 3, title: "Deep", line: 4 },
    { command: "paragraph", level: 4, title: "Paragraph", line: 5 },
    { command: "subparagraph", level: 5, title: "Subparagraph", line: 6 },
  ]);
});

test("allows up to three leading spaces and keeps inline math in titles", () => {
  const note = "  \\section{A $x$ {nested} title} \\label{sec:a}\n";
  expect(findSectionHeadings(note)).toEqual([
    { command: "section", level: 1, title: "A $x$ {nested} title", line: 0 },
  ]);
});

test("skips headings in frontmatter, code, math and theorem blocks", () => {
  const note = [
    "---",
    "title: \\section{Frontmatter}",
    "---",
    "\\section{Real}",
    "```latex",
    "\\section{Fenced}",
    "```",
    "~~~",
    "\\section{Tilde fenced}",
    "~~~",
    "    \\section{Indented code}",
    "\t\\section{Tab-indented code}",
    "> \\section{Quoted}",
    "$$",
    "\\section{Dollar math}",
    "$$",
    "§§",
    "\\section{Section math}",
    "§§",
    "\\begin{equation}",
    "\\section{Math environment}",
    "\\end{equation}",
    "\\begin{theorem}",
    "\\section{Theorem body}",
    "\\end{theorem}",
    "\\section{Still found}",
  ].join("\n");

  const headings = findSectionHeadings(note);
  expect(headings.map((heading) => heading.title)).toEqual(["Real", "Still found"]);
  expect(headings.map((heading) => heading.line)).toEqual([3, 25]);
});

test("keeps a heading after a theorem example outside the block", () => {
  const note = [
    "> \\begin{theorem}",
    "> text",
    "> \\end{theorem}",
    "",
    "\\section{After a quoted example}",
  ].join("\n");

  expect(findSectionHeadings(note).map((heading) => heading.title)).toEqual([
    "After a quoted example",
  ]);
});

test("reads CRLF notes with the correct line numbers", () => {
  const note = "---\r\ntitle: Note\r\n---\r\n\\section{After}\r\n\\subsection{Next}";
  expect(findSectionHeadings(note).map(({ command, title, line }) => ({ command, title, line }))).toEqual([
    { command: "section", title: "After", line: 3 },
    { command: "subsection", title: "Next", line: 4 },
  ]);
});

test("isTexNotePath accepts .tex.md notes regardless of case", () => {
  expect(isTexNotePath("Notes/Waves.tex.md")).toBe(true);
  expect(isTexNotePath("Notes/WAVES.TEX.MD")).toBe(true);
  expect(isTexNotePath("Notes/Waves.md")).toBe(false);
  expect(isTexNotePath("Notes/Waves.tex")).toBe(false);
});

test("moveToSection switches reading view to source and moves the cursor", async () => {
  const { view, calls } = makeView("preview");

  await moveToSection(view, introHeading);

  expect(calls.setState).toEqual([
    {
      state: { file: "Notes/Waves.tex.md", mode: "source", source: false },
      result: { history: false },
    },
  ]);
  expect(calls.setCursor).toEqual([{ line: 5, ch: 0 }]);
  expect(calls.scroll).toEqual([
    { range: { from: { line: 5, ch: 0 }, to: { line: 5, ch: 0 } }, center: true },
  ]);
  expect(calls.focus).toBe(1);
});

test("moveToSection keeps editing mode and moves the cursor", async () => {
  const { view, calls } = makeView("source");
  const heading: SectionHeading = { command: "subsection", level: 2, title: "Next", line: 7 };

  await moveToSection(view, heading);

  expect(calls.setState).toEqual([]);
  expect(calls.setCursor).toEqual([{ line: 7, ch: 0 }]);
  expect(calls.scroll).toEqual([
    { range: { from: { line: 7, ch: 0 }, to: { line: 7, ch: 0 } }, center: true },
  ]);
  expect(calls.focus).toBe(1);
});

test("revealSectionHeading reuses the active note view", async () => {
  const { view, calls, file } = makeView("preview");
  const host = {
    activeView: () => view,
    openFile: async () => {
      throw new Error("the active note must be reused");
    },
  };

  expect(await revealSectionHeading(host, file, introHeading)).toBe(true);
  expect(calls.setState).toEqual([
    {
      state: { file: "Notes/Waves.tex.md", mode: "source", source: false },
      result: { history: false },
    },
  ]);
  expect(calls.setCursor).toEqual([{ line: 5, ch: 0 }]);
  expect(calls.focus).toBe(1);
});

test("revealSectionHeading opens the note when another view is active", async () => {
  const other = makeView("source", "Notes/Other.tex.md");
  const opened = makeView("preview");
  let requested: SectionFile | null = null;
  const host = {
    activeView: () => other.view,
    openFile: async (file: SectionFile) => {
      requested = file;
      return opened.view;
    },
  };
  const target: SectionFile = { path: "Notes/Waves.tex.md" };

  expect(await revealSectionHeading(host, target, introHeading)).toBe(true);
  expect(requested).toBe(target);
  expect(opened.calls.setCursor).toEqual([{ line: 5, ch: 0 }]);
  expect(opened.calls.focus).toBe(1);
});

test("revealSectionHeading reports failure when no view can be opened", async () => {
  const host = {
    activeView: () => null,
    openFile: async () => null,
  };
  expect(await revealSectionHeading(host, { path: "Notes/Waves.tex.md" }, introHeading)).toBe(false);
});

test("picker command asks for a .tex.md note when no file is open", async () => {
  const notices: string[] = [];
  const host: SectionPickerHost = {
    activeView: () => null,
    activeFile: () => null,
    readFile: async () => "",
    openPicker: () => {
      throw new Error("the picker must not open");
    },
    reveal: async () => false,
    notify: (message) => notices.push(message),
  };

  await openSectionPickerWith(host);

  expect(notices).toEqual(["Open a .tex.md note first."]);
});

test("picker command rejects ordinary Markdown notes", async () => {
  const notices: string[] = [];
  const host: SectionPickerHost = {
    activeView: () => null,
    activeFile: () => ({ path: "Notes/plain.md" }),
    readFile: async () => "",
    openPicker: () => {
      throw new Error("the picker must not open");
    },
    reveal: async () => false,
    notify: (message) => notices.push(message),
  };

  await openSectionPickerWith(host);

  expect(notices).toEqual(["Go to section works in .tex.md notes."]);
});

test("picker command reports a note without section headings", async () => {
  const notices: string[] = [];
  const host: SectionPickerHost = {
    activeView: () => null,
    activeFile: () => ({ path: "Notes/Waves.tex.md" }),
    readFile: async () => "```\n\\section{Hidden}\n```",
    openPicker: () => {
      throw new Error("the picker must not open");
    },
    reveal: async () => false,
    notify: (message) => notices.push(message),
  };

  await openSectionPickerWith(host);

  expect(notices).toEqual(["This note has no section headings."]);
});

test("picker command reports read errors", async () => {
  const notices: string[] = [];
  const host: SectionPickerHost = {
    activeView: () => null,
    activeFile: () => ({ path: "Notes/Waves.tex.md" }),
    readFile: async () => {
      throw new Error("disk offline");
    },
    openPicker: () => {
      throw new Error("the picker must not open");
    },
    reveal: async () => false,
    notify: (message) => notices.push(message),
  };

  await openSectionPickerWith(host);

  expect(notices).toEqual(["Could not read the note: Error: disk offline"]);
});

test("picker command reads the editor buffer and jumps to the chosen heading", async () => {
  const { view, calls } = makeView("preview");
  const opened: Array<{
    headings: SectionHeading[];
    choose: (heading: SectionHeading) => void;
  }> = [];
  const notices: string[] = [];
  const host: SectionPickerHost = {
    activeView: () => view,
    activeFile: () => null,
    readFile: async () => {
      throw new Error("the editor buffer must be used");
    },
    openPicker: (headings, onChoose) => {
      opened.push({ headings, choose: onChoose });
    },
    reveal: (file, heading) =>
      revealSectionHeading(
        { activeView: () => view, openFile: async () => null },
        file,
        heading
      ),
    notify: (message) => notices.push(message),
  };

  await openSectionPickerWith(host);

  expect(opened).toHaveLength(1);
  expect(opened[0].headings.map((heading) => heading.title)).toEqual(["Intro", "Next"]);
  expect(opened[0].headings.map((heading) => heading.line)).toEqual([0, 1]);

  opened[0].choose(opened[0].headings[1]);
  await flush();

  expect(notices).toEqual([]);
  expect(calls.setCursor).toEqual([{ line: 1, ch: 0 }]);
  expect(calls.focus).toBe(1);
});

test("picker command reports a failed reveal", async () => {
  const { view } = makeView("source");
  const notices: string[] = [];
  let choose: ((heading: SectionHeading) => void) | null = null;
  const host: SectionPickerHost = {
    activeView: () => view,
    activeFile: () => null,
    readFile: async () => "",
    openPicker: (_headings, onChoose) => {
      choose = onChoose;
    },
    reveal: async () => false,
    notify: (message) => notices.push(message),
  };

  await openSectionPickerWith(host);
  choose?.(introHeading);
  await flush();

  expect(notices).toEqual(["Could not open the section."]);
});

test("picker command reports a reveal exception", async () => {
  const { view } = makeView("source");
  const notices: string[] = [];
  let choose: ((heading: SectionHeading) => void) | null = null;
  const host: SectionPickerHost = {
    activeView: () => view,
    activeFile: () => null,
    readFile: async () => "",
    openPicker: (_headings, onChoose) => {
      choose = onChoose;
    },
    reveal: async () => {
      throw new Error("boom");
    },
    notify: (message) => notices.push(message),
  };

  await openSectionPickerWith(host);
  choose?.(introHeading);
  await flush();

  expect(notices).toEqual(["Could not go to the section: Error: boom"]);
});
