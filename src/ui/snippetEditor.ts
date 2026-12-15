import { Modal, Notice, renderMath, Setting, setIcon } from "obsidian";
import type TeXNotesPlugin from "../main";
import { modeForExpansion } from "../snippets/matching";
import { describeTabstops, stripSnippetSyntax } from "../snippets/tabstops";
import { renderMixedText } from "../render/latexText";
import { uniqueTrigger } from "../snippets/triggers";
import { ConfirmModal } from "./confirm";
import {
  newSnippet,
  Snippet,
  SnippetExpand,
  SnippetMode,
  SNIPPET_SYNTAX_HELP,
} from "../snippets/types";

export interface SnippetEditorOptions {
  snippet?: Snippet;
  initialExpansion?: string;
  initialMode?: SnippetMode;
  onSaved?: (snippet: Snippet) => void;
}

function guessTrigger(expansion: string): string {
  const commands: Array<[RegExp, string]> = [
    [/^\\section\b/, "sec"],
    [/^\\subsection\b/, "sub"],
    [/^\\subsubsection\b/, "subsub"],
    [/^\\chapter\b/, "chap"],
    [/^\\paragraph\b/, "par"],
    [/^\\begin\{equation/, "eq"],
    [/^\\begin\{align/, "align"],
    [/^\\begin\{pmatrix/, "mat"],
    [/^\\begin\{tikzpicture/, "tikz"],
    [/^```tikz/, "tikz"],
    [/^\\begin\{figure/, "figure"],
    [/^\\begin\{table/, "table"],
  ];
  for (const [pattern, trigger] of commands) {
    if (pattern.test(expansion)) return trigger;
  }
  return "";
}

export class SnippetEditorModal extends Modal {
  private readonly plugin: TeXNotesPlugin;
  private readonly options: SnippetEditorOptions;
  private trigger = "";
  private description = "";
  private replacement = "";
  private mode: SnippetMode = "any";
  private expand: SnippetExpand = "tab";
  private category = "My shortcuts";
  private regex = false;
  private flags = "";
  private priority = 0;
  private errorEl: HTMLElement | null = null;
  private previewEl: HTMLElement | null = null;
  private previewTimer: number | null = null;

  constructor(plugin: TeXNotesPlugin, options: SnippetEditorOptions = {}) {
    super(plugin.app);
    this.plugin = plugin;
    this.options = options;
    if (options.snippet) {
      const snippet = options.snippet;
      this.trigger = snippet.trigger;
      this.description = snippet.description;
      this.replacement = snippet.replacement;
      this.mode = snippet.mode;
      this.expand = snippet.expand;
      this.category = snippet.category;
      this.regex = snippet.regex;
      this.flags = snippet.flags ?? "";
      this.priority = snippet.priority;
    } else {
      this.replacement = options.initialExpansion ?? "";
      this.mode = options.initialMode ?? modeForExpansion(this.replacement);
      this.trigger = uniqueTrigger(guessTrigger(this.replacement.trim()), plugin.settings.snippets);
    }
  }

  onOpen(): void {
    const { contentEl, titleEl, modalEl } = this;
    modalEl.addClass("tex-notes-modal");
    contentEl.empty();
    titleEl.setText(this.options.snippet ? "Edit LaTeX shortcut" : "New LaTeX shortcut");

    contentEl.createEl("p", {
      cls: "tex-notes-modal-subtitle",
      text: this.options.snippet
        ? "Change how this shortcut expands."
        : "A shortcut can insert one command or an entire LaTeX section.",
    });

    new Setting(contentEl)
      .setName("Shortcut")
      .setDesc("The text you type. Keep it short — sec, frac, eq, tikz.")
      .addText((text) => {
        text.setPlaceholder("sec").setValue(this.trigger);
        text.inputEl.addClass("tex-notes-monospace");
        text.onChange((value) => {
          this.trigger = value;
        });
      });

    new Setting(contentEl)
      .setName("Description")
      .setDesc("Shown in the picker and the status bar hint.")
      .addText((text) => {
        text.setPlaceholder("LaTeX section").setValue(this.description);
        text.onChange((value) => {
          this.description = value;
        });
      });

    const grid = contentEl.createDiv({ cls: "tex-notes-form-grid" });

    new Setting(grid)
      .setName("Mode")
      .setDesc("Math: inside $…$ / $$…$$. Text: outside math.")
      .addDropdown((dropdown) => {
        dropdown
          .addOption("any", "Anywhere")
          .addOption("math", "Math only")
          .addOption("text", "Text only")
          .setValue(this.mode)
          .onChange((value) => {
            this.mode = value as SnippetMode;
            this.schedulePreview();
          });
      });

    new Setting(grid)
      .setName("Expand")
      .setDesc("Auto expands after a delimiter. Tab waits for the Tab key.")
      .addDropdown((dropdown) => {
        dropdown
          .addOption("tab", "With Tab")
          .addOption("auto", "Automatically")
          .setValue(this.expand)
          .onChange((value) => {
            this.expand = value as SnippetExpand;
          });
      });

    new Setting(contentEl)
      .setName("Category")
      .setDesc("Groups shortcuts in the picker and settings.")
      .addText((text) => {
        text.setPlaceholder("My shortcuts").setValue(this.category);
        text.onChange((value) => {
          this.category = value.trim() || "My shortcuts";
        });
      });

    const expansionSetting = new Setting(contentEl)
      .setName("Expansion")
      .setDesc("The LaTeX or Markdown this shortcut inserts. This is where a whole section can live.");
    expansionSetting.settingEl.addClass("tex-notes-expansion-setting");
    expansionSetting.addTextArea((text) => {
      text.setValue(this.replacement);
      text.inputEl.rows = 11;
      text.inputEl.addClass("tex-notes-expansion-input");
      text.onChange((value) => {
        this.replacement = value;
        this.schedulePreview();
      });
    });

    const helper = contentEl.createDiv({ cls: "tex-notes-syntax-help" });
    helper.createEl("div", { cls: "tex-notes-syntax-title", text: "Snippet syntax" });
    for (const line of SNIPPET_SYNTAX_HELP.split("\n")) {
      helper.createEl("div", { cls: "tex-notes-syntax-line", text: line });
    }
    helper.createEl("div", { cls: "tex-notes-syntax-line tex-notes-syntax-muted", text: describeTabstops(this.replacement) });

    const advanced = contentEl.createEl("details", { cls: "tex-notes-advanced" });
    advanced.createEl("summary", { text: "Advanced: regular expressions" });
    new Setting(advanced)
      .setName("Regex trigger")
      .setDesc("Use a JavaScript regular expression as the trigger. Capture groups are available as [[1]], [[2]]…")
      .addToggle((toggle) =>
        toggle.setValue(this.regex).onChange((value) => {
          this.regex = value;
        })
      );
    new Setting(advanced).setName("Flags").setDesc("Optional regex flags: i, u, s.").addText((text) => {
      text.setPlaceholder("i").setValue(this.flags);
      text.inputEl.addClass("tex-notes-monospace");
      text.onChange((value) => {
        this.flags = value;
      });
    });
    new Setting(advanced)
      .setName("Priority")
      .setDesc("Higher priority shortcuts win when two triggers overlap.")
      .addText((text) => {
        text.setPlaceholder("0").setValue(String(this.priority));
        text.inputEl.addClass("tex-notes-monospace");
        text.onChange((value) => {
          const parsed = Number(value);
          this.priority = Number.isFinite(parsed) ? parsed : 0;
        });
      });

    const previewSection = contentEl.createDiv({ cls: "tex-notes-preview-section" });
    previewSection.createEl("div", { cls: "tex-notes-preview-label", text: "Preview" });
    this.previewEl = previewSection.createDiv({ cls: "tex-notes-preview" });

    this.errorEl = contentEl.createDiv({ cls: "tex-notes-form-error" });
    this.errorEl.hide();

    const buttons = contentEl.createDiv({ cls: "tex-notes-modal-buttons" });
    const saveButton = buttons.createEl("button", { cls: "mod-cta", text: this.options.snippet ? "Save shortcut" : "Create shortcut" });
    saveButton.addEventListener("click", () => {
      void this.save();
    });

    const cancelButton = buttons.createEl("button", { text: "Cancel" });
    cancelButton.addEventListener("click", () => this.close());

    if (this.options.snippet) {
      const deleteButton = buttons.createEl("button", { cls: "mod-warning tex-notes-delete-button" });
      setIcon(deleteButton.createSpan({ cls: "tex-notes-button-icon" }), "trash-2");
      deleteButton.appendText("Delete");
      deleteButton.addEventListener("click", () => {
        void this.deleteSnippet();
      });
    }

    this.schedulePreview();
  }

  private schedulePreview(): void {
    if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => {
      void this.renderPreview();
    }, 150);
  }

  private async renderPreview(): Promise<void> {
    if (!this.previewEl) return;
    const el = this.previewEl;
    el.empty();

    const clean = stripSnippetSyntax(this.replacement || "");
    if (!clean.trim()) {
      el.createEl("span", { cls: "tex-notes-preview-empty", text: "Nothing to preview yet." });
      return;
    }

    if (this.mode === "math" && !clean.includes("$")) {
      const math = el.createDiv({ cls: "tex-notes-preview-math" });
      try {
        math.appendChild(renderMath(clean, true));
        return;
      } catch {
        math.remove();
      }
    }

    renderMixedText(el, clean);
    if (!el.textContent?.trim() && !el.querySelector("mjx-container")) {
      const pre = el.createEl("pre", { cls: "tex-notes-preview-code" });
      pre.createEl("code", { text: clean });
    }
  }

  private async save(): Promise<void> {
    const trigger = this.trigger.trim();
    if (!trigger) {
      this.showError("Give the shortcut a trigger first.");
      return;
    }
    if (!this.replacement.trim()) {
      this.showError("The expansion cannot be empty. Add at least one LaTeX command.");
      return;
    }
    if (this.regex) {
      try {
        new RegExp(`(?:${trigger})$`);
      } catch (error) {
        this.showError(`That regular expression is invalid: ${String(error)}`);
        return;
      }
    }

    const duplicate = this.plugin.settings.snippets.find(
      (snippet) => snippet.id !== this.options.snippet?.id && snippet.trigger === trigger
    );
    if (duplicate) {
      const suggestion = uniqueTrigger(trigger, this.plugin.settings.snippets, this.options.snippet?.id);
      this.showError(`“${trigger}” is already used by another shortcut. Try “${suggestion}”.`);
      return;
    }

    const existing = this.options.snippet;
    if (existing) {
      existing.trigger = trigger;
      existing.replacement = this.replacement;
      existing.description = this.description.trim();
      existing.mode = this.mode;
      existing.expand = this.expand;
      existing.category = this.category;
      existing.regex = this.regex;
      existing.flags = this.flags.trim() || undefined;
      existing.priority = this.priority;
      await this.plugin.saveSettings();
      this.options.onSaved?.(existing);
      new Notice(`Shortcut “${trigger}” updated.`);
    } else {
      const snippet = newSnippet({
        trigger,
        replacement: this.replacement,
        description: this.description,
        mode: this.mode,
        expand: this.expand,
        category: this.category,
        regex: this.regex,
        flags: this.flags.trim() || undefined,
        priority: this.priority,
      });
      this.plugin.settings.snippets.push(snippet);
      await this.plugin.saveSettings();
      this.options.onSaved?.(snippet);
      const how = this.expand === "auto" ? "It expands automatically after a delimiter." : "Type it and press Tab.";
      new Notice(`Shortcut “${trigger}” created. ${how}`, 6000);
    }

    this.close();
  }

  private async deleteSnippet(): Promise<void> {
    const snippet = this.options.snippet;
    if (!snippet) return;

    new ConfirmModal(this.plugin.app, {
      title: "Delete shortcut?",
      message: `“${snippet.trigger}” will be permanently removed from your library.`,
      confirmText: "Delete",
      dangerous: true,
      onConfirm: async () => {
        const index = this.plugin.settings.snippets.findIndex((item) => item.id === snippet.id);
        if (index >= 0) this.plugin.settings.snippets.splice(index, 1);
        await this.plugin.saveSettings();
        this.options.onSaved?.(snippet);
        new Notice(`Shortcut “${snippet.trigger}” deleted.`);
        this.close();
      },
    }).open();
  }

  private showError(message: string): void {
    if (!this.errorEl) return;
    this.errorEl.setText(message);
    this.errorEl.show();
  }

  onClose(): void {
    if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
    this.contentEl.empty();
  }
}

