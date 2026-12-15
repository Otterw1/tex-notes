import { FuzzyMatch, FuzzySuggestModal, Notice } from "obsidian";
import type TeXNotesPlugin from "../main";
import { insertSnippetAtCursor } from "../snippets/engine";
import { Snippet, snippetExpandLabel, snippetModeLabel } from "../snippets/types";

export class SnippetPickerModal extends FuzzySuggestModal<Snippet> {
  private readonly plugin: TeXNotesPlugin;

  constructor(plugin: TeXNotesPlugin) {
    super(plugin.app);
    this.plugin = plugin;
    this.setPlaceholder("Search LaTeX shortcuts — symbols, commands, sections…");
    this.setInstructions([
      { command: "↵", purpose: "insert shortcut" },
      { command: "esc", purpose: "dismiss" },
    ]);
  }

  getItems(): Snippet[] {
    return this.plugin.settings.snippets
      .filter((snippet) => snippet.enabled)
      .slice()
      .sort((a, b) => a.category.localeCompare(b.category) || a.trigger.localeCompare(b.trigger));
  }

  getItemText(item: Snippet): string {
    return `${item.trigger} ${item.description} ${item.category} ${item.mode} ${item.expand}`;
  }

  renderSuggestion(match: FuzzyMatch<Snippet>, el: HTMLElement): void {
    const snippet = match.item;
    el.addClass("tex-notes-suggestion");

    el.createEl("code", { cls: "tex-notes-chip tex-notes-chip-large", text: snippet.trigger });

    const body = el.createDiv({ cls: "tex-notes-suggestion-body" });
    body.createEl("div", {
      cls: "tex-notes-suggestion-title",
      text: snippet.description || "Untitled shortcut",
    });

    const meta = body.createDiv({ cls: "tex-notes-suggestion-meta" });
    meta.createSpan({ text: snippet.category });
    meta.createSpan({ cls: "tex-notes-dot", text: "·" });
    meta.createSpan({ text: snippetModeLabel(snippet.mode) });
    meta.createSpan({ cls: "tex-notes-dot", text: "·" });
    meta.createSpan({ text: snippetExpandLabel(snippet.expand) });
  }

  onChooseItem(item: Snippet): void {
    if (!insertSnippetAtCursor(this.plugin.app, item)) {
      new Notice("Open a Markdown note first, then insert a shortcut.");
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export function openSnippetPicker(plugin: TeXNotesPlugin): void {
  if (!plugin.settings.snippets.some((snippet) => snippet.enabled)) {
    new Notice("You have no enabled shortcuts. Create one from a selection or in TeX Notes settings.");
    return;
  }
  new SnippetPickerModal(plugin).open();
}


