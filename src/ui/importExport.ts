import { Modal, Notice } from "obsidian";
import type TeXNotesPlugin from "../main";
import { ensureUniqueSnippetIds, normalizeSnippet, Snippet } from "../snippets/types";
import { ensureUniqueTriggers } from "../snippets/triggers";
import { ConfirmModal } from "./confirm";

export class SnippetExportModal extends Modal {
  private readonly plugin: TeXNotesPlugin;

  constructor(plugin: TeXNotesPlugin) {
    super(plugin.app);
    this.plugin = plugin;
  }

  onOpen(): void {
    const { contentEl, titleEl, modalEl } = this;
    modalEl.addClass("tex-notes-modal");
    titleEl.setText("Export shortcuts");
    contentEl.createEl("p", {
      text: "Copy this JSON to back up your shortcuts or share them with another vault.",
    });

    const json = JSON.stringify(this.plugin.settings.snippets, null, 2);
    const textarea = contentEl.createEl("textarea", { cls: "tex-notes-json" });
    textarea.value = json;
    textarea.rows = 16;
    textarea.readOnly = true;

    const buttons = contentEl.createDiv({ cls: "tex-notes-modal-buttons" });
    buttons.createEl("button", { cls: "mod-cta", text: "Copy JSON" }).addEventListener("click", () => {
      void navigator.clipboard.writeText(json).then(
        () => new Notice(`Copied ${this.plugin.settings.snippets.length} shortcuts.`),
        () => new Notice("Could not access the clipboard. Select the text and copy it manually.")
      );
    });
    buttons.createEl("button", { text: "Select all" }).addEventListener("click", () => {
      textarea.focus();
      textarea.select();
    });
    buttons.createEl("button", { text: "Close" }).addEventListener("click", () => this.close());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export class SnippetImportModal extends Modal {
  private readonly plugin: TeXNotesPlugin;
  private readonly onDone: () => void;
  private imported: Snippet[] = [];
  private errorEl: HTMLElement | null = null;

  constructor(plugin: TeXNotesPlugin, onDone: () => void) {
    super(plugin.app);
    this.plugin = plugin;
    this.onDone = onDone;
  }

  onOpen(): void {
    const { contentEl, titleEl, modalEl } = this;
    modalEl.addClass("tex-notes-modal");
    titleEl.setText("Import shortcuts");
    contentEl.createEl("p", {
      text: "Paste a JSON array exported by TeX Notes (or the same array inside a { \"snippets\": … } object).",
    });

    const textarea = contentEl.createEl("textarea", { cls: "tex-notes-json" });
    textarea.rows = 12;
    textarea.placeholder = '[{ "trigger": "sec", "replacement": "\\\\section{${0:Title}}", "mode": "text", "expand": "tab" }]';

    this.errorEl = contentEl.createDiv({ cls: "tex-notes-form-error" });
    this.errorEl.hide();

    const buttons = contentEl.createDiv({ cls: "tex-notes-modal-buttons" });

    const parse = (): Snippet[] | null => {
      const raw = textarea.value.trim();
      if (!raw) {
        this.showError("Paste some JSON first.");
        return null;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        const list = Array.isArray(parsed)
          ? parsed
          : parsed && typeof parsed === "object" && Array.isArray((parsed as { snippets?: unknown }).snippets)
            ? (parsed as { snippets: unknown[] }).snippets
            : null;
        if (!list) {
          this.showError("Expected a JSON array of shortcuts.");
          return null;
        }
        const snippets = list.map((item, index) => normalizeSnippet(item, index)).filter((item): item is Snippet => item !== null);
        if (!snippets.length) {
          this.showError("No valid shortcuts were found in that JSON.");
          return null;
        }
        this.errorEl?.hide();
        return snippets;
      } catch (error) {
        this.showError(`That is not valid JSON: ${String(error)}`);
        return null;
      }
    };

    buttons.createEl("button", { cls: "mod-cta", text: "Add to library" }).addEventListener("click", () => {
      const snippets = parse();
      if (!snippets) return;
      this.imported = ensureUniqueTriggers(
        ensureUniqueSnippetIds(
          snippets,
          this.plugin.settings.snippets.map((snippet) => snippet.id)
        ),
        this.plugin.settings.snippets
      );
      void this.finish(true);
    });

    buttons.createEl("button", { text: "Replace library" }).addEventListener("click", () => {
      const snippets = parse();
      if (!snippets || !this.errorEl) return;
      this.imported = ensureUniqueTriggers(ensureUniqueSnippetIds(snippets));
      this.close();
      new ConfirmModal(this.app, {
        title: "Replace all shortcuts?",
        message: `This removes your current ${this.plugin.settings.snippets.length} shortcuts and imports ${snippets.length} instead. Export a backup first if you are unsure.`,
        confirmText: "Replace library",
        dangerous: true,
        onConfirm: async () => {
          this.plugin.settings.snippets = this.imported;
          await this.plugin.saveSettings();
          this.onDone();
          new Notice(`Imported ${snippets.length} shortcuts.`);
        },
      }).open();
    });

    buttons.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
  }

  private async finish(append: boolean): Promise<void> {
    if (!this.imported.length) return;
    if (append) {
      this.plugin.settings.snippets.push(...this.imported);
    }
    await this.plugin.saveSettings();
    this.onDone();
    new Notice(`Imported ${this.imported.length} shortcuts.`);
    this.close();
  }

  private showError(message: string): void {
    if (!this.errorEl) return;
    this.errorEl.setText(message);
    this.errorEl.show();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
