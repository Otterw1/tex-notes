import { App, editorInfoField, finishRenderMath, MarkdownView, renderMath } from "obsidian";
import { EditorState, Extension, Range, StateEffect, StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, WidgetType } from "@codemirror/view";
import { detectMode } from "../snippets/matching";
import type TeXNotesPlugin from "../main";
import {
  findTheoremBlocks,
  isTopLevelTheoremStart,
  MATH_ENVIRONMENT_SOURCE,
  mathEnvironmentSource,
  type TheoremBlock,
} from "./environments";
import { findVisibleSectionMath, renderMixedText } from "./latexText";
import { createTheoremElement } from "./theorem";
import { headingLevel, SECTION_PATTERN } from "./latexBlocks";
import { sectionMathLiteral } from "../sectionMath";
import { svgDataUrl } from "../tex/tikzRenderer";

const SECTION_LINE = new RegExp(SECTION_PATTERN.source, "gm");

const MATH_ENVIRONMENT = new RegExp(MATH_ENVIRONMENT_SOURCE, "g");

const TIKZ_BLOCK = /(^|\n)([ \t]*)```tikz[^\n]*\n([\s\S]*?)\n[ \t]*```(?=\n|$)/g;

const refreshLivePreview = StateEffect.define<null>();

class HeadingWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly level: number
  ) {
    super();
  }

  eq(other: HeadingWidget): boolean {
    return other.text === this.text && other.level === this.level;
  }

  toDOM(): HTMLElement {
    const element = document.createElement(`h${this.level}`);
    element.className = `tex-notes-live-heading tex-notes-live-h${this.level}`;
    renderMixedText(element, this.text);
    return element;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

/** Inline §…§ and display math rendered by MathJax. */
class MathWidget extends WidgetType {
  constructor(
    readonly source: string,
    readonly display: boolean,
    readonly className: string
  ) {
    super();
  }

  eq(other: MathWidget): boolean {
    return other.source === this.source && other.display === this.display && other.className === this.className;
  }

  toDOM(): HTMLElement {
    const wrapper = document.createElement(this.display ? "div" : "span");
    wrapper.className = this.className;
    try {
      wrapper.appendChild(renderMath(this.source, this.display));
      finishRenderMath();
    } catch {
      wrapper.textContent = this.display ? this.source : sectionMathLiteral(this.source, false);
    }
    return wrapper;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

class TheoremWidget extends WidgetType {
  constructor(
    readonly block: TheoremBlock,
    readonly number: number | null,
    readonly trailing: string
  ) {
    super();
  }

  eq(other: TheoremWidget): boolean {
    return (
      other.block.name === this.block.name &&
      other.block.title === this.block.title &&
      other.block.body === this.block.body &&
      other.number === this.number &&
      other.trailing === this.trailing
    );
  }

  toDOM(): HTMLElement {
    const element = createTheoremElement(this.block, this.number);
    if (this.trailing) {
      const tail = document.createElement("div");
      tail.className = "tex-notes-theorem-tail";
      renderMixedText(tail, this.trailing);
      element.appendChild(tail);
    }
    return element;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

class TikzPreviewWidget extends WidgetType {
  private readonly plugin: TeXNotesPlugin;
  private readonly source: string;
  private readonly signature: string;

  constructor(plugin: TeXNotesPlugin, source: string) {
    super();
    this.plugin = plugin;
    this.source = source;
    this.signature = `${plugin.settings.engine}\u0000${plugin.settings.texBinFolder}\u0000${plugin.settings.dvisvgmPath}\u0000${plugin.settings.tikzPreamble}\u0000${plugin.settings.invertTikzInDarkMode}`;
  }

  eq(other: TikzPreviewWidget): boolean {
    return other.source === this.source && other.signature === this.signature;
  }

  toDOM(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "tex-notes-live-tikz";
    if (this.plugin.settings.invertTikzInDarkMode) wrapper.classList.add("tex-notes-tikz--invert");
    wrapper.textContent = "Rendering TikZ…";

    void this.plugin.renderer
      .render(this.source, "tikz")
      .then((result) => {
        if (!wrapper.isConnected) return;
        wrapper.replaceChildren();
        if (result.svg) {
          const image = document.createElement("img");
          image.className = "tex-notes-tikz-image";
          image.src = svgDataUrl(result.svg);
          image.alt = "TikZ diagram";
          wrapper.appendChild(image);
        } else {
          wrapper.classList.add("tex-notes-live-tikz-error");
          wrapper.textContent = result.error ?? "TikZ could not be rendered.";
        }
      })
      .catch((error: unknown) => {
        if (!wrapper.isConnected) return;
        wrapper.classList.add("tex-notes-live-tikz-error");
        wrapper.textContent = `TikZ could not be rendered: ${String(error)}`;
      });

    return wrapper;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

interface PendingDecoration {
  from: number;
  to: number;
  decoration: Decoration;
}

function touchesSelection(state: EditorState, from: number, to: number): boolean {
  return state.selection.ranges.some((range) => range.from <= to && range.to >= from);
}

/**
 * Build the entire decoration set from editor state, not from a view plugin.
 * CodeMirror forbids block decorations supplied by view plugins; a state field
 * is the supported home for block replacements and block widgets.
 */
export function buildLivePreviewDecorations(state: EditorState, plugin: TeXNotesPlugin): DecorationSet {
  const settings = plugin.settings;
  if (!settings.livePreviewLatex && !settings.renderTikz) return Decoration.none;

  const file = state.field(editorInfoField, false)?.file;
  if (!file) return Decoration.none;

  const isTexNote = file.path.toLowerCase().endsWith(".tex.md");
  const doc = state.doc.toString();
  const decorations: PendingDecoration[] = [];

  if (isTexNote && settings.livePreviewLatex) {
    SECTION_LINE.lastIndex = 0;
    let section: RegExpExecArray | null;
    while ((section = SECTION_LINE.exec(doc))) {
      const line = state.doc.lineAt(section.index);
      if (touchesSelection(state, line.from, line.to)) continue;
      if (detectMode(doc, line.from) !== "text") continue;

      decorations.push({
        from: line.from,
        to: line.to,
        decoration: Decoration.replace({
          widget: new HeadingWidget(section[2].trim(), headingLevel(section[1])),
          block: true,
        }),
      });
    }

    // Render LaTeX math environments below their source instead of hiding the
    // source, so the environment stays easy to edit.
    MATH_ENVIRONMENT.lastIndex = 0;
    let environment: RegExpExecArray | null;
    while ((environment = MATH_ENVIRONMENT.exec(doc))) {
      const start = environment.index;
      const end = start + environment[0].length;
      if (touchesSelection(state, start, end)) continue;
      if (detectMode(doc, start) === "code") continue;

      const startLine = state.doc.lineAt(start);
      const endLine = state.doc.lineAt(end);
      if (doc.slice(startLine.from, start).trim() !== "" || doc.slice(end, endLine.to).trim() !== "") continue;

      decorations.push({
        from: endLine.to,
        to: endLine.to,
        decoration: Decoration.widget({
          widget: new MathWidget(mathEnvironmentSource(environment[0]), true, "tex-notes-live-math"),
          side: 1,
          block: true,
        }),
      });
    }

    // Theorem-like blocks replace their source while the cursor is outside,
    // exactly like section headings. Counting happens even for a block that is
    // being edited, so later numbers stay stable.
    let theoremNumber = 0;
    for (const theorem of findTheoremBlocks(doc)) {
      // Indented code and blockquotes are not top-level blocks; do not number
      // or replace them, and do not let them shift later numbers.
      if (!isTopLevelTheoremStart(doc, theorem.from)) continue;
      if (detectMode(doc, theorem.from) !== "text") continue;
      if (theorem.counter) theoremNumber += 1;

      const startLine = state.doc.lineAt(theorem.from);
      const endLine = state.doc.lineAt(theorem.to);
      if (touchesSelection(state, startLine.from, endLine.to)) continue;
      if (doc.slice(startLine.from, theorem.from).trim() !== "") continue;
      const trailing = doc.slice(theorem.to, endLine.to).trim();

      decorations.push({
        from: startLine.from,
        to: endLine.to,
        decoration: Decoration.replace({
          widget: new TheoremWidget(theorem, theorem.counter ? theoremNumber : null, trailing),
          block: true,
        }),
      });
    }
  }

  if (settings.livePreviewLatex) {
    for (const range of findVisibleSectionMath(doc)) {
      if (touchesSelection(state, range.from, range.to)) continue;

      if (!range.display) {
        decorations.push({
          from: range.from,
          to: range.to,
          decoration: Decoration.replace({
            widget: new MathWidget(range.source, false, "tex-notes-live-inline-math"),
          }),
        });
        continue;
      }

      const startLine = state.doc.lineAt(range.from);
      const endLine = state.doc.lineAt(range.to);
      const lineAligned =
        doc.slice(startLine.from, range.from).trim() === "" && doc.slice(range.to, endLine.to).trim() === "";

      if (lineAligned) {
        decorations.push({
          from: startLine.from,
          to: endLine.to,
          decoration: Decoration.replace({
            widget: new MathWidget(range.source, true, "tex-notes-live-math"),
            block: true,
          }),
        });
      } else {
        decorations.push({
          from: endLine.to,
          to: endLine.to,
          decoration: Decoration.widget({
            widget: new MathWidget(range.source, true, "tex-notes-live-math"),
            side: 1,
            block: true,
          }),
        });
      }
    }
  }

  if (settings.renderTikz) {
    TIKZ_BLOCK.lastIndex = 0;
    let block: RegExpExecArray | null;
    while ((block = TIKZ_BLOCK.exec(doc))) {
      const start = block.index + block[1].length;
      const end = block.index + block[0].length;
      if (touchesSelection(state, start, end)) continue;
      // Do not render a tikz example that is itself inside a Markdown code block.
      if (detectMode(doc, block.index) === "code") continue;

      const endLine = state.doc.lineAt(end);
      decorations.push({
        from: endLine.to,
        to: endLine.to,
        decoration: Decoration.widget({
          widget: new TikzPreviewWidget(plugin, block[3].trim()),
          side: 1,
          block: true,
        }),
      });
    }
  }

  decorations.sort((a, b) => a.from - b.from || a.to - b.to);
  const ranges: Range<Decoration>[] = [];
  let lastEnd = -1;
  for (const item of decorations) {
    if (item.from < lastEnd) continue;
    ranges.push(item.decoration.range(item.from, item.to));
    lastEnd = item.to;
  }
  return Decoration.set(ranges, true);
}

export function createLivePreviewExtension(plugin: TeXNotesPlugin): Extension {
  const field = StateField.define<DecorationSet>({
    create: (state) => buildLivePreviewDecorations(state, plugin),
    update: (value, transaction) => {
      if (transaction.docChanged || transaction.selection) {
        return buildLivePreviewDecorations(transaction.state, plugin);
      }
      if (transaction.effects.some((effect) => effect.is(refreshLivePreview))) {
        return buildLivePreviewDecorations(transaction.state, plugin);
      }
      return value;
    },
    provide: (stateField) => EditorView.decorations.from(stateField),
  });

  // State fields are created before Obsidian's editorInfoField may be readable,
  // so ask for one rebuild after the editor is attached.
  const initializer = ViewPlugin.fromClass(
    class {
      constructor(view: EditorView) {
        queueMicrotask(() => {
          if (!view.dom.isConnected) return;
          view.dispatch({ effects: refreshLivePreview.of(null) });
        });
      }
    }
  );

  return [field, initializer];
}

/** Rebuild open editors after a rendering setting changes. */
export function refreshLivePreviewEditors(app: App): void {
  app.workspace.iterateAllLeaves((leaf) => {
    if (!(leaf.view instanceof MarkdownView)) return;
    const editor = leaf.view.editor as unknown as { cm?: EditorView };
    let view = editor?.cm;
    if (!view) {
      const content = leaf.view.containerEl.querySelector<HTMLElement>(".cm-content");
      if (content) view = EditorView.findFromDOM(content) ?? undefined;
    }
    view?.dispatch({ effects: refreshLivePreview.of(null) });
  });
}
