import { findTheoremBlocks, isTopLevelTheoremStart } from "../render/environments";
import { headingLevel, SECTION_PATTERN } from "../render/latexBlocks";
import { detectMode } from "../snippets/matching";

export interface SectionHeading {
  /** Command name without the leading backslash or star: `section`, `subsection`, … */
  command: string;
  /** Heading level, 1 for part/chapter/section through 5 for subparagraph. */
  level: number;
  /** Full title, without the optional short title and trailing label. */
  title: string;
  /** 0-based line index of the command. */
  line: number;
}

export interface SectionFile {
  path: string;
}

export function isTexNotePath(path: string): boolean {
  return path.toLowerCase().endsWith(".tex.md");
}

function withoutCarriageReturn(line: string): string {
  return line.endsWith("\r") ? line.slice(0, -1) : line;
}

function frontmatterEndLine(lines: string[]): number {
  const first = withoutCarriageReturn(lines[0] ?? "").replace(/^\uFEFF/, "");
  if (first !== "---") return -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (withoutCarriageReturn(lines[index]) === "---") return index;
  }
  return -1;
}

/**
 * Every section command that the note renders as a heading, in source order.
 * Lines in frontmatter, code, math and rendered theorem-like blocks are
 * skipped, and only commands at columns 0–3 are included, matching reading
 * view's block rules. Live preview and the section picker share this list.
 */
export function findSectionHeadings(text: string): SectionHeading[] {
  const lines = text.split("\n");
  const frontmatterEnd = frontmatterEndLine(lines);
  const theoremBlocks = findTheoremBlocks(text).filter(
    (block) => isTopLevelTheoremStart(text, block.from) && detectMode(text, block.from) === "text"
  );
  const headings: SectionHeading[] = [];
  let offset = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const lineStart = offset;
    const rawLine = lines[index];
    offset += rawLine.length + 1;
    if (index <= frontmatterEnd) continue;

    const line = withoutCarriageReturn(rawLine);
    const leading = /^[ \t]*/.exec(line)?.[0] ?? "";
    if (leading.length > 3 || leading.includes("\t")) continue;

    const match = SECTION_PATTERN.exec(line);
    if (!match) continue;
    if (detectMode(text, lineStart) !== "text") continue;
    if (theoremBlocks.some((block) => lineStart >= block.from && lineStart < block.to)) continue;

    headings.push({
      command: match[1],
      level: headingLevel(match[1]),
      title: match[2].trim(),
      line: index,
    });
  }

  return headings;
}

export interface SectionCursorView {
  editor: {
    setCursor(position: { line: number; ch: number }): void;
    scrollIntoView(
      range: { from: { line: number; ch: number }; to: { line: number; ch: number } },
      center?: boolean
    ): void;
    focus(): void;
  };
  getMode(): "source" | "preview";
  getState(): Record<string, unknown>;
  setState(state: unknown, result: { history: boolean }): Promise<void>;
}

export interface SectionNoteView extends SectionCursorView {
  file: SectionFile | null;
  editor: SectionCursorView["editor"] & { getValue(): string };
}

/** Move the editor cursor to a heading line, switching out of reading view when needed. */
export async function moveToSection(view: SectionCursorView, heading: SectionHeading): Promise<void> {
  if (view.getMode() === "preview") {
    await view.setState({ ...view.getState(), mode: "source" }, { history: false });
  }

  const position = { line: heading.line, ch: 0 };
  view.editor.setCursor(position);
  view.editor.scrollIntoView({ from: position, to: position }, true);
  view.editor.focus();
}

export interface SectionRevealHost {
  activeView(): SectionNoteView | null;
  openFile(file: SectionFile): Promise<SectionNoteView | null>;
}

/** Focus the note view that contains the heading, then move the cursor there. */
export async function revealSectionHeading(
  host: SectionRevealHost,
  file: SectionFile,
  heading: SectionHeading
): Promise<boolean> {
  let view = host.activeView();
  if (!view || view.file?.path !== file.path) {
    view = await host.openFile(file);
  }
  if (!view || view.file?.path !== file.path) return false;

  await moveToSection(view, heading);
  return true;
}

export interface SectionPickerHost {
  activeView(): SectionNoteView | null;
  activeFile(): SectionFile | null;
  readFile(file: SectionFile): Promise<string>;
  openPicker(headings: SectionHeading[], onChoose: (heading: SectionHeading) => void): void;
  reveal(file: SectionFile, heading: SectionHeading): Promise<boolean>;
  notify(message: string, timeout?: number): void;
}

export async function openSectionPickerWith(host: SectionPickerHost): Promise<void> {
  try {
    const view = host.activeView();
    const file = view?.file ?? host.activeFile();
    if (!file) {
      host.notify("Open a .tex.md note first.");
      return;
    }
    if (!isTexNotePath(file.path)) {
      host.notify("Go to section works in .tex.md notes.");
      return;
    }

    const source =
      view && view.file?.path === file.path ? view.editor.getValue() : await host.readFile(file);
    const headings = findSectionHeadings(source);
    if (!headings.length) {
      host.notify("This note has no section headings.");
      return;
    }

    host.openPicker(headings, (heading) => {
      void host
        .reveal(file, heading)
        .then((found) => {
          if (!found) host.notify("Could not open the section.");
        })
        .catch((error) => {
          host.notify(`Could not go to the section: ${String(error)}`, 8000);
        });
    });
  } catch (error) {
    host.notify(`Could not read the note: ${String(error)}`, 8000);
  }
}
