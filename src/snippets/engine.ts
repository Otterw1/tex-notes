import { App, MarkdownView, Notice } from "obsidian";
import { EditorSelection, Extension, Prec, StateEffect, StateField } from "@codemirror/state";
import { EditorView, keymap, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { findSnippetMatch, resolveReplacement, SnippetMatch } from "./matching";
import { mapTabstops, parseTabstops, RelativeTabstop } from "./tabstops";
import { Snippet } from "./types";

export interface SnippetRuntimeSettings {
  snippets: Snippet[];
  enableShortcuts: boolean;
  onlyTexMd: boolean;
  showStatusHint: boolean;
}

interface AbsoluteTabstop extends RelativeTabstop {
  from: number;
  to: number;
}

interface TabstopState {
  stops: AbsoluteTabstop[];
  index: number;
}

const setTabstopsEffect = StateEffect.define<TabstopState | null>();

const tabstopField = StateField.define<TabstopState | null>({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setTabstopsEffect)) return effect.value;
    }

    if (!value) return null;
    if (transaction.isUserEvent("undo") || transaction.isUserEvent("redo")) return null;

    if (transaction.docChanged) {
      const mapped = mapTabstops(value.stops, transaction.changes);
      if (!mapped.length) return null;
      return { ...value, stops: mapped };
    }

    if (transaction.selection) {
      const head = transaction.selection.main.head;
      if (!value.stops.some((stop) => head >= stop.from && head <= stop.to)) return null;
    }

    return value;
  },
});

export function getActiveEditorView(app: App): EditorView | null {
  const view = app.workspace.getActiveViewOfType(MarkdownView);
  if (!view) return null;
  const cm = (view.editor as unknown as { cm?: EditorView }).cm;
  if (cm) return cm;
  const content = view.containerEl.querySelector<HTMLElement>(".cm-content");
  return content ? EditorView.findFromDOM(content) : null;
}

export function fileSupportsSnippets(app: App, settings: SnippetRuntimeSettings): boolean {
  const file = app.workspace.getActiveFile();
  if (!file || file.extension !== "md") return false;
  if (settings.onlyTexMd && !file.path.toLowerCase().endsWith(".tex.md")) return false;
  return true;
}

function expandMatch(view: EditorView, match: SnippetMatch, selectedText = ""): void {
  const raw = resolveReplacement(match.snippet, match.groups, selectedText);
  const parsed = parseTabstops(raw);
  const offset = match.from;
  const stops: AbsoluteTabstop[] = parsed.stops.map((stop) => ({
    ...stop,
    from: offset + stop.from,
    to: offset + stop.to,
  }));
  const first = stops[0];

  view.dispatch({
    changes: { from: match.from, to: match.to, insert: parsed.text },
    selection: first ? EditorSelection.range(first.from, first.to) : EditorSelection.cursor(offset + parsed.text.length),
    effects: setTabstopsEffect.of(stops.length ? { stops, index: 0 } : null),
    scrollIntoView: true,
    userEvent: "input.complete",
  });
}

function jumpTabstop(view: EditorView, direction: 1 | -1): boolean {
  const state = view.state.field(tabstopField, false);
  if (!state || !state.stops.length) return false;

  if (direction < 0 && state.index === 0) return true;

  const next = state.index + direction;
  if (next >= state.stops.length) {
    const last = state.stops[state.stops.length - 1];
    view.dispatch({
      selection: EditorSelection.cursor(last.to),
      effects: setTabstopsEffect.of(null),
      scrollIntoView: true,
    });
    return true;
  }

  const stop = state.stops[next];
  view.dispatch({
    selection: EditorSelection.range(stop.from, stop.to),
    effects: setTabstopsEffect.of({ ...state, index: next }),
    scrollIntoView: true,
  });
  return true;
}

function clearTabstops(view: EditorView): boolean {
  const state = view.state.field(tabstopField, false);
  if (!state) return false;
  view.dispatch({ effects: setTabstopsEffect.of(null) });
  return true;
}

function handleTab(view: EditorView, app: App, getSettings: () => SnippetRuntimeSettings): boolean {
  if (jumpTabstop(view, 1)) return true;

  const settings = getSettings();
  if (!settings.enableShortcuts || !fileSupportsSnippets(app, settings)) return false;

  const selection = view.state.selection.main;
  if (!selection.empty) return false;

  const match = findSnippetMatch(view.state.doc.toString(), selection.head, settings.snippets, "tab");
  if (!match) return false;

  expandMatch(view, match);
  return true;
}

export function insertSnippetAtCursor(app: App, snippet: Snippet): boolean {
  const view = getActiveEditorView(app);
  if (!view) {
    new Notice("Open a Markdown note before inserting a shortcut.");
    return false;
  }

  const selection = view.state.selection.main;
  const selectedText = view.state.sliceDoc(selection.from, selection.to);
  let from = selection.from;
  let to = selection.to;
  let groups: RegExpExecArray | undefined;

  if (selection.empty) {
    const doc = view.state.doc.toString();
    if (snippet.regex) {
      const match = findSnippetMatch(doc, selection.from, [snippet], "tab");
      if (match) {
        from = match.from;
        to = match.to;
        groups = match.groups;
      }
    } else if (snippet.trigger && doc.slice(Math.max(0, selection.from - snippet.trigger.length), selection.from) === snippet.trigger) {
      from = selection.from - snippet.trigger.length;
    }
  }

  const synthetic: SnippetMatch = { snippet, from, to, groups };
  expandMatch(view, synthetic, selectedText);
  return true;
}

export interface SnippetEngine {
  extension: Extension;
}

/**
 * Register the CodeMirror extension that powers shortcut expansion.
 *
 * Auto shortcuts expand on a typed delimiter (so prose is never rewritten in
 * the middle of a word). Tab shortcuts expand on demand and are also shown in
 * the status bar, which makes the library discoverable without memorising it.
 */
export function createSnippetEngine(
  app: App,
  getSettings: () => SnippetRuntimeSettings,
  onHint: (hint: string) => void
): SnippetEngine {
  let lastHint = "";
  const setHint = (hint: string) => {
    if (hint === lastHint) return;
    lastHint = hint;
    onHint(hint);
  };

  const keymapExtension = Prec.highest(
    keymap.of([
      {
        key: "Tab",
        run: (view) => handleTab(view, app, getSettings),
      },
      {
        key: "Shift-Tab",
        run: (view) => jumpTabstop(view, -1),
      },
      {
        key: "Escape",
        run: (view) => clearTabstops(view),
      },
    ])
  );

  const autoExpander = ViewPlugin.fromClass(
    class {
      update(update: ViewUpdate): void {
        const settings = getSettings();
        const supported = settings.enableShortcuts && fileSupportsSnippets(app, settings);
        if (!supported) {
          setHint("");
          return;
        }

        this.updateHint(update, settings);
        if (!update.docChanged || update.view.composing) return;

        const transaction = update.transactions[update.transactions.length - 1];
        if (!transaction) return;
        if (transaction.effects.some((effect) => effect.is(setTabstopsEffect))) return;
        if (transaction.isUserEvent("undo") || transaction.isUserEvent("redo") || transaction.isUserEvent("input.paste")) return;
        if (!update.startState.selection.main.empty || !update.state.selection.main.empty) return;
        if (update.state.doc.length - update.startState.doc.length !== 1) return;

        const position = update.state.selection.main.head;
        queueMicrotask(() => {
          if (!update.view.dom.isConnected) return;
          const state = update.view.state;
          if (!state.selection.main.empty || state.selection.main.head !== position) return;

          const currentSettings = getSettings();
          if (!currentSettings.enableShortcuts || !fileSupportsSnippets(app, currentSettings)) return;

          const match = findSnippetMatch(state.doc.toString(), position, currentSettings.snippets, "auto");
          if (match) expandMatch(update.view, match);
        });
      }

      private updateHint(update: ViewUpdate, settings: SnippetRuntimeSettings): void {
        if (!settings.showStatusHint || !update.view.hasFocus || update.view.composing) {
          setHint("");
          return;
        }

        const selection = update.state.selection.main;
        if (!selection.empty) {
          setHint("");
          return;
        }

        const match = findSnippetMatch(update.state.doc.toString(), selection.head, settings.snippets, "tab");
        if (!match) {
          setHint("");
          return;
        }

        const label = match.snippet.description || "shortcut";
        setHint(`Tab → ${match.snippet.trigger}  ·  ${label}`);
      }
    }
  );

  return {
    extension: [tabstopField, keymapExtension, autoExpander],
  };
}
