import { Notice, Platform, Plugin } from "obsidian";
import { createSnippetEngine } from "./snippets/engine";
import { ensureUniqueSnippetIds, normalizeSnippet, Snippet } from "./snippets/types";
import { createLivePreviewExtension } from "./render/livePreview";
import { createTexPostProcessor } from "./render/postProcessor";
import { TeXNotesSettingTab, TeXNotesSettings, defaultSettings } from "./settings";
import { createNewTexNote } from "./notes/newNote";
import { compileNoteToPdf, exportNoteToTex } from "./tex/exportService";
import { registerTikzProcessors, TikzRenderer } from "./tex/tikzRenderer";
import { HelpModal } from "./ui/help";
import { openSnippetPicker } from "./ui/picker";
import { openSectionPicker } from "./ui/sectionPicker";
import { SnippetEditorModal } from "./ui/snippetEditor";

export default class TeXNotesPlugin extends Plugin {
  settings!: TeXNotesSettings;
  renderer!: TikzRenderer;
  private statusBar: HTMLElement | null = null;
  private saveQueue: Promise<void> = Promise.resolve();

  async onload(): Promise<void> {
    this.settings = await this.loadSettings();
    this.renderer = new TikzRenderer(this);

    this.addSettingTab(new TeXNotesSettingTab(this.app, this));

    const snippetEngine = createSnippetEngine(this.app, () => this.settings, (hint) => this.updateHint(hint));
    this.registerEditorExtension(snippetEngine.extension);
    this.registerEditorExtension(createLivePreviewExtension(this));

    if (this.settings.openTexFilesAsMarkdown) {
      try {
        this.registerExtensions(["tex"], "markdown");
      } catch (error) {
        console.warn("TeX Notes could not register .tex with the Markdown view:", error);
        new Notice("The .tex extension is already registered by another plugin.");
      }
    }

    if (Platform.isDesktopApp) {
      this.statusBar = this.addStatusBarItem();
      this.statusBar.addClass("tex-notes-status");
      this.statusBar.setAttribute("aria-label", "Open the LaTeX shortcut picker");
      this.statusBar.style.display = "none";
      this.registerDomEvent(this.statusBar, "click", () => openSnippetPicker(this));
    }

    this.registerMarkdownPostProcessor(createTexPostProcessor(this), 100);
    registerTikzProcessors(this);

    this.registerCommands();
    this.registerMenus();
  }

  async saveSettings(): Promise<void> {
    // Serialize writes so rapid settings edits cannot persist an older snapshot.
    const snapshot = JSON.stringify(this.settings);
    this.saveQueue = this.saveQueue.catch(() => undefined).then(async () => {
      if (JSON.stringify(this.settings) !== snapshot) return;
      await this.saveData(this.settings);
    });
    await this.saveQueue;
  }

  private async loadSettings(): Promise<TeXNotesSettings> {
    const settings = defaultSettings();
    const data = (await this.loadData()) as (Partial<TeXNotesSettings> & { snippets?: unknown }) | null;
    if (!data || typeof data !== "object") return settings;

    Object.assign(settings, data);

    if (Array.isArray(data.snippets)) {
      settings.snippets = data.snippets
        .map((item, index) => normalizeSnippet(item, index))
        .filter((item): item is Snippet => item !== null);
    } else if (!Array.isArray(settings.snippets)) {
      settings.snippets = defaultSettings().snippets;
    }

    settings.snippets = ensureUniqueSnippetIds(settings.snippets);

    if (!["pdflatex", "lualatex", "xelatex"].includes(settings.engine)) settings.engine = "pdflatex";
    if (!["article", "report", "book", "standalone"].includes(settings.documentClass)) settings.documentClass = "article";
    if (!["10pt", "11pt", "12pt"].includes(settings.fontSize)) settings.fontSize = "11pt";

    return settings;
  }

  private updateHint(hint: string): void {
    if (!this.statusBar) return;
    if (!hint || !this.settings.showStatusHint) {
      this.statusBar.setText("");
      this.statusBar.style.display = "none";
      return;
    }
    this.statusBar.setText(hint);
    this.statusBar.style.display = "";
    this.statusBar.title = "Insert this LaTeX shortcut";
  }

  private createShortcutFromSelection(editorSelection: string): void {
    new SnippetEditorModal(this, {
      initialExpansion: editorSelection,
      onSaved: () => {
        if (this.settings.showStatusHint) {
          new Notice("The new shortcut is ready. Its status-bar hint appears while you type.", 5000);
        }
      },
    }).open();
  }

  private registerCommands(): void {
    this.addCommand({
      id: "new-tex-note",
      name: "New TeX note (.tex.md)",
      callback: () => {
        void createNewTexNote(this);
      },
    });

    this.addCommand({
      id: "insert-shortcut",
      name: "Insert LaTeX shortcut",
      callback: () => openSnippetPicker(this),
    });

    this.addCommand({
      id: "go-to-section",
      name: "Go to section",
      callback: () => {
        void openSectionPicker(this);
      },
    });

    this.addCommand({
      id: "create-shortcut-from-selection",
      name: "Create LaTeX shortcut from selection",
      editorCallback: (editor) => {
        this.createShortcutFromSelection(editor.getSelection());
      },
    });

    this.addCommand({
      id: "export-tex",
      name: "Export note to .tex",
      callback: () => {
        void exportNoteToTex(this);
      },
    });

    this.addCommand({
      id: "compile-pdf",
      name: "Compile note to PDF",
      callback: () => {
        void compileNoteToPdf(this);
      },
    });

    this.addCommand({
      id: "show-help",
      name: "Show TeX Notes help",
      callback: () => new HelpModal(this).open(),
    });

    this.addCommand({
      id: "clear-tikz-cache",
      name: "Clear TikZ render cache",
      callback: async () => {
        await this.renderer.clearCache();
        new Notice("TikZ render cache cleared.");
      },
    });
  }

  private registerMenus(): void {
    this.addRibbonIcon("file-plus-2", "New TeX note (.tex.md)", () => {
      void createNewTexNote(this);
    });

    this.addRibbonIcon("sigma", "Insert LaTeX shortcut", () => {
      openSnippetPicker(this);
    });

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        const selection = editor.getSelection();
        if (selection.trim()) {
          menu.addItem((item) =>
            item
              .setTitle("Create LaTeX shortcut from selection")
              .setIcon("sigma")
              .onClick(() => this.createShortcutFromSelection(selection))
          );
        }
        menu.addItem((item) =>
          item
            .setTitle("Insert LaTeX shortcut")
            .setIcon("command")
            .onClick(() => openSnippetPicker(this))
        );
      })
    );
  }
}

