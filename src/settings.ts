import { App, Notice, PluginSettingTab, Setting, setIcon } from "obsidian";
import type TeXNotesPlugin from "./main";
import {
  categoryOrder,
  createDefaultSnippets,
  Snippet,
  snippetExpandLabel,
  snippetModeLabel,
} from "./snippets/types";
import { SnippetEditorModal } from "./ui/snippetEditor";
import { SnippetExportModal, SnippetImportModal } from "./ui/importExport";
import { ConfirmModal } from "./ui/confirm";
import { HelpModal } from "./ui/help";
import { testToolchain, TexEngine, ToolCheck } from "./tex/tools";
import { compileNoteToPdf, exportNoteToTex } from "./tex/exportService";
import { refreshLivePreviewEditors } from "./render/livePreview";

export interface TeXNotesSettings {
  snippets: Snippet[];
  enableShortcuts: boolean;
  onlyTexMd: boolean;
  showStatusHint: boolean;

  newNoteTemplate: string;
  newNoteFolder: string;

  livePreviewLatex: boolean;
  renderTikz: boolean;
  invertTikzInDarkMode: boolean;
  tikzPreamble: string;
  openTexFilesAsMarkdown: boolean;

  documentClass: string;
  fontSize: string;
  margin: string;
  extraPreamble: string;
  engine: TexEngine;
  texBinFolder: string;
  dvisvgmPath: string;
  outputFolder: string;
  openPdfAfterCompile: boolean;
}

export function defaultSettings(): TeXNotesSettings {
  return {
    snippets: createDefaultSnippets(),
    enableShortcuts: true,
    onlyTexMd: false,
    showStatusHint: true,

    newNoteTemplate: [
      "---",
      "title: {{title}}",
      "author: ",
      "date: {{date}}",
      "---",
      "",
      "\\section{{{title}}}",
      "",
    ].join("\n"),
    newNoteFolder: "",

    livePreviewLatex: true,
    renderTikz: true,
    invertTikzInDarkMode: true,
    tikzPreamble: "",
    openTexFilesAsMarkdown: false,

    documentClass: "article",
    fontSize: "11pt",
    margin: "2.5cm",
    extraPreamble: "",
    engine: "pdflatex",
    texBinFolder: "",
    dvisvgmPath: "",
    outputFolder: "",
    openPdfAfterCompile: true,
  };
}

export class TeXNotesSettingTab extends PluginSettingTab {
  plugin: TeXNotesPlugin;
  private query = "";
  private listEl: HTMLElement | null = null;
  private countEl: HTMLElement | null = null;
  private refreshTimer: number | null = null;

  constructor(app: App, plugin: TeXNotesPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("tex-notes-settings");

    containerEl.createEl("p", {
      cls: "tex-notes-intro",
      text: "LaTeX shortcuts, .tex.md notes, TikZ diagrams and PDF export — all rendered and compiled on this computer.",
    });

    this.renderQuickStart(containerEl);
    this.renderSnippetSection(containerEl);
    this.renderBehaviour(containerEl);
    this.renderNotes(containerEl);
    this.renderRendering(containerEl);
    this.renderExport(containerEl);
    this.renderAbout(containerEl);
  }

  private renderQuickStart(container: HTMLElement): void {
    const card = container.createDiv({ cls: "tex-notes-callout" });
    card.createEl("div", { cls: "tex-notes-callout-title", text: "Turn any LaTeX into a shortcut" });
    const list = card.createEl("ol", { cls: "tex-notes-callout-list" });
    list.createEl("li", { text: "Select a command, an equation or a whole LaTeX section in a note." });
    list.createEl("li", { text: "Run “Create LaTeX shortcut from selection” from the command palette or the editor context menu." });
    list.createEl("li", { text: "Give it a short trigger and choose Tab or automatic expansion." });

    const actions = card.createDiv({ cls: "tex-notes-callout-actions" });
    actions.createEl("button", { cls: "mod-cta", text: "New shortcut…" }).addEventListener("click", () => {
      new SnippetEditorModal(this.plugin, { onSaved: () => this.refreshList() }).open();
    });
    actions.createEl("button", { text: "Open help" }).addEventListener("click", () => {
      new HelpModal(this.plugin).open();
    });
  }

  private renderSnippetSection(container: HTMLElement): void {
    const header = container.createDiv({ cls: "tex-notes-section-header" });
    const title = header.createDiv({ cls: "tex-notes-section-title" });
    title.createEl("h2", { text: "Shortcuts" });
    this.countEl = title.createEl("span", { cls: "tex-notes-count" });

    header.createEl("p", {
      text: "Every shortcut can be a single command or a complete section. Tab shortcuts show a hint in the status bar while they match.",
    });

    const toolbar = container.createDiv({ cls: "tex-notes-snippet-toolbar" });

    const search = toolbar.createEl("input", { cls: "tex-notes-search-input" });
    search.type = "search";
    search.placeholder = "Filter shortcuts…";
    search.value = this.query;
    search.addEventListener("input", () => {
      this.query = search.value;
      this.refreshList();
    });

    toolbar.createEl("button", { cls: "mod-cta", text: "Add shortcut" }).addEventListener("click", () => {
      new SnippetEditorModal(this.plugin, { onSaved: () => this.refreshList() }).open();
    });

    toolbar.createEl("button", { text: "Import" }).addEventListener("click", () => {
      new SnippetImportModal(this.plugin, () => this.refreshList()).open();
    });

    toolbar.createEl("button", { text: "Export" }).addEventListener("click", () => {
      new SnippetExportModal(this.plugin).open();
    });

    this.listEl = container.createDiv({ cls: "tex-notes-snippet-list" });
    this.refreshList();

    new Setting(container)
      .setName("Restore the starter library")
      .setDesc("Replaces your current shortcuts with the built-in command, math, section and TikZ library.")
      .addButton((button) =>
        button
          .setButtonText("Restore defaults")
          .setWarning()
          .onClick(() => {
            new ConfirmModal(this.app, {
              title: "Restore the starter library?",
              message: `This replaces all ${this.plugin.settings.snippets.length} current shortcuts with the built-in library. Your custom shortcuts are removed.`,
              confirmText: "Restore defaults",
              dangerous: true,
              onConfirm: async () => {
                this.plugin.settings.snippets = createDefaultSnippets();
                await this.plugin.saveSettings();
                this.refreshList();
                new Notice("Starter shortcut library restored.");
              },
            }).open();
          })
      );
  }

  private refreshList(): void {
    if (!this.listEl) return;
    const all = this.plugin.settings.snippets;
    if (this.countEl) {
      const enabled = all.filter((snippet) => snippet.enabled).length;
      this.countEl.setText(`${enabled}/${all.length} enabled`);
    }

    this.listEl.empty();
    const query = this.query.trim().toLowerCase();
    const filtered = all.filter((snippet) => {
      if (!query) return true;
      return (
        snippet.trigger.toLowerCase().includes(query) ||
        snippet.description.toLowerCase().includes(query) ||
        snippet.category.toLowerCase().includes(query)
      );
    });

    if (!filtered.length) {
      const empty = this.listEl.createDiv({ cls: "tex-notes-empty" });
      empty.createEl("div", { cls: "tex-notes-empty-title", text: all.length ? "No shortcuts match that filter." : "No shortcuts yet." });
      empty.createEl("div", { text: all.length ? "Try a shorter search." : "Add one, or restore the starter library below." });
      return;
    }

    const order = categoryOrder(all);
    const groups = new Map<string, Snippet[]>();
    for (const snippet of filtered) {
      const list = groups.get(snippet.category) ?? [];
      list.push(snippet);
      groups.set(snippet.category, list);
    }
    const categoryNames = [...groups.keys()].sort((a, b) => {
      const indexA = order.indexOf(a);
      const indexB = order.indexOf(b);
      return (indexA < 0 ? 999 : indexA) - (indexB < 0 ? 999 : indexB) || a.localeCompare(b);
    });

    for (const category of categoryNames) {
      const items = groups.get(category) ?? [];
      const group = this.listEl.createDiv({ cls: "tex-notes-snippet-group" });
      const groupHeader = group.createDiv({ cls: "tex-notes-snippet-group-header" });
      groupHeader.createEl("span", { text: category });
      groupHeader.createEl("span", { cls: "tex-notes-count", text: String(items.length) });

      for (const snippet of items) {
        this.renderSnippetRow(group, snippet);
      }
    }
  }

  private renderSnippetRow(parent: HTMLElement, snippet: Snippet): void {
    const row = parent.createDiv({ cls: "tex-notes-snippet-row" });
    if (!snippet.enabled) row.addClass("tex-notes-snippet-disabled");

    const main = row.createDiv({ cls: "tex-notes-snippet-main" });
    main.createEl("code", { cls: "tex-notes-chip", text: snippet.trigger });
    const body = main.createDiv({ cls: "tex-notes-snippet-text" });
    body.createEl("div", {
      cls: "tex-notes-snippet-name",
      text: snippet.description || "Untitled shortcut",
    });

    const badges = body.createDiv({ cls: "tex-notes-badges" });
    badges.createSpan({ cls: "tex-notes-badge", text: snippetModeLabel(snippet.mode) });
    badges.createSpan({ cls: "tex-notes-badge", text: snippetExpandLabel(snippet.expand) });
    if (snippet.regex) badges.createSpan({ cls: "tex-notes-badge", text: "regex" });

    const actions = row.createDiv({ cls: "tex-notes-snippet-actions" });
    const toggle = actions.createEl("input", { cls: "tex-notes-switch" });
    toggle.type = "checkbox";
    toggle.checked = snippet.enabled;
    toggle.setAttribute("aria-label", snippet.enabled ? "Disable shortcut" : "Enable shortcut");
    toggle.addEventListener("change", () => {
      snippet.enabled = toggle.checked;
      row.classList.toggle("tex-notes-snippet-disabled", !snippet.enabled);
      void this.plugin.saveSettings();
      this.refreshList();
    });

    const edit = actions.createEl("button", { cls: "clickable-icon" });
    edit.setAttribute("aria-label", "Edit shortcut");
    setIcon(edit, "pencil");
    edit.addEventListener("click", () => {
      new SnippetEditorModal(this.plugin, {
        snippet,
        onSaved: () => this.refreshList(),
      }).open();
    });

    const remove = actions.createEl("button", { cls: "clickable-icon" });
    remove.setAttribute("aria-label", "Delete shortcut");
    setIcon(remove, "trash-2");
    remove.addEventListener("click", () => {
      new ConfirmModal(this.app, {
        title: "Delete shortcut?",
        message: `“${snippet.trigger}” will be removed from ${snippet.category}.`,
        confirmText: "Delete",
        dangerous: true,
        onConfirm: async () => {
          const index = this.plugin.settings.snippets.findIndex((item) => item.id === snippet.id);
          if (index >= 0) this.plugin.settings.snippets.splice(index, 1);
          await this.plugin.saveSettings();
          this.refreshList();
          new Notice(`Shortcut “${snippet.trigger}” deleted.`);
        },
      }).open();
    });
  }

  private renderBehaviour(container: HTMLElement): void {
    container.createEl("h2", { text: "Expansion" });

    new Setting(container)
      .setName("Enable shortcut expansion")
      .setDesc("Turn every trigger off without deleting your library.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enableShortcuts).onChange(async (value) => {
          this.plugin.settings.enableShortcuts = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(container)
      .setName("Only expand inside .tex.md notes")
      .setDesc("When off, shortcuts also work in ordinary Markdown notes.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.onlyTexMd).onChange(async (value) => {
          this.plugin.settings.onlyTexMd = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(container)
      .setName("Show Tab shortcuts in the status bar")
      .setDesc("While a trigger matches, the status bar shows what Tab will insert.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showStatusHint).onChange(async (value) => {
          this.plugin.settings.showStatusHint = value;
          await this.plugin.saveSettings();
        })
      );
  }

  private renderNotes(container: HTMLElement): void {
    container.createEl("h2", { text: ".tex.md notes" });
    container.createEl("p", {
      cls: "tex-notes-section-note",
      text: "A .tex.md file is a Markdown note whose name ends in .tex. Obsidian indexes and renders it normally, so $math$ and Markdown keep working while the note remains recognisably LaTeX.",
    });

    new Setting(container)
      .setName("New note template")
      .setDesc("Used by “New TeX note”. Variables: {{title}}, {{date}}, {{time}}.")
      .addTextArea((text) => {
        text.setValue(this.plugin.settings.newNoteTemplate);
        text.inputEl.rows = 10;
        text.inputEl.addClass("tex-notes-expansion-input");
        text.onChange(async (value) => {
          this.plugin.settings.newNoteTemplate = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(container)
      .setName("New note folder")
      .setDesc("Vault-relative folder. Leave empty to create the note beside the current note.")
      .addText((text) => {
        text.setPlaceholder("e.g. Notes/TeX").setValue(this.plugin.settings.newNoteFolder);
        text.onChange(async (value) => {
          this.plugin.settings.newNoteFolder = value.trim();
          await this.plugin.saveSettings();
        });
      });

    new Setting(container)
      .setName("Open .tex files in the Markdown editor")
      .setDesc("Also registers the plain .tex extension. This changes how Obsidian indexes .tex files and needs a restart.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.openTexFilesAsMarkdown).onChange(async (value) => {
          this.plugin.settings.openTexFilesAsMarkdown = value;
          await this.plugin.saveSettings();
          new Notice("Restart Obsidian to apply the .tex file association.");
        })
      );
  }

  private renderRendering(container: HTMLElement): void {
    container.createEl("h2", { text: "Rendering" });

    new Setting(container)
      .setName("Live preview for LaTeX blocks")
      .setDesc("Render \\section commands, math environments and theorem-like blocks in .tex.md notes, plus §…§ and §§…§§ math in any Markdown note, while editing.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.livePreviewLatex).onChange(async (value) => {
          this.plugin.settings.livePreviewLatex = value;
          await this.plugin.saveSettings();
          refreshLivePreviewEditors(this.app);
        })
      );

    new Setting(container)
      .setName("Render TikZ blocks")
      .setDesc("Compile ```tikz blocks with your local TeX installation. Requires dvisvgm.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.renderTikz).onChange(async (value) => {
          this.plugin.settings.renderTikz = value;
          await this.plugin.saveSettings();
          refreshLivePreviewEditors(this.app);
        })
      );

    new Setting(container)
      .setName("Invert diagrams in dark mode")
      .setDesc("Keeps black TikZ lines visible on dark themes.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.invertTikzInDarkMode).onChange(async (value) => {
          this.plugin.settings.invertTikzInDarkMode = value;
          await this.plugin.saveSettings();
          refreshLivePreviewEditors(this.app);
        })
      );

    new Setting(container)
      .setName("TikZ preamble")
      .setDesc("Extra packages or libraries added to every TikZ block, e.g. \\usepackage{circuitikz}.")
      .addTextArea((text) => {
        text.setPlaceholder("\\usetikzlibrary{arrows.meta}").setValue(this.plugin.settings.tikzPreamble);
        text.inputEl.rows = 4;
        text.inputEl.addClass("tex-notes-expansion-input");
        text.onChange(async (value) => {
          this.plugin.settings.tikzPreamble = value;
          await this.plugin.saveSettings();
          this.scheduleRefresh();
        });
      });

    const toolStatus = container.createDiv({ cls: "tex-notes-toolchain-status" });
    const testButton = new Setting(container)
      .setName("TeX installation")
      .setDesc("TeX Notes uses pdflatex/latexmk and dvisvgm from your own installation.")
      .addButton((button) =>
        button.setButtonText("Test installation").onClick(async () => {
          testButton.settingEl.addClass("tex-notes-testing");
          toolStatus.empty();
          toolStatus.createDiv({ cls: "tex-notes-toolchain-loading", text: "Checking TeX tools…" });
          const checks = await testToolchain(
            {
              engine: this.plugin.settings.engine,
              texBinFolder: this.plugin.settings.texBinFolder,
              dvisvgmPath: this.plugin.settings.dvisvgmPath,
            },
            true
          );
          renderToolChecks(toolStatus, checks);
          testButton.settingEl.removeClass("tex-notes-testing");
        })
      )
      .addButton((button) =>
        button.setButtonText("Clear render cache").onClick(async () => {
          await this.plugin.renderer.clearCache();
          new Notice("TikZ render cache cleared.");
        })
      );
    testButton.settingEl.addClass("tex-notes-toolchain-setting");
  }

  private renderExport(container: HTMLElement): void {
    container.createEl("h2", { text: "Export & PDF" });
    container.createEl("p", {
      cls: "tex-notes-section-note",
      text: "Markdown is converted locally to a standalone LaTeX document. Headings become sections, lists become itemize/enumerate, code becomes verbatim, and math is preserved exactly.",
    });

    new Setting(container)
      .setName("Document class")
      .setDesc("Class used for exported documents and compiled PDFs.")
      .addDropdown((dropdown) => {
        for (const name of ["article", "report", "book", "standalone"]) {
          dropdown.addOption(name, name);
        }
        dropdown.setValue(this.plugin.settings.documentClass).onChange(async (value) => {
          this.plugin.settings.documentClass = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(container)
      .setName("Font size")
      .setDesc("Document class option.")
      .addDropdown((dropdown) => {
        for (const size of ["10pt", "11pt", "12pt"]) dropdown.addOption(size, size);
        dropdown.setValue(this.plugin.settings.fontSize).onChange(async (value) => {
          this.plugin.settings.fontSize = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(container)
      .setName("Page margin")
      .setDesc("Geometry package margin, e.g. 2.5cm.")
      .addText((text) => {
        text.setPlaceholder("2.5cm").setValue(this.plugin.settings.margin);
        text.onChange(async (value) => {
          this.plugin.settings.margin = value.trim() || "2.5cm";
          await this.plugin.saveSettings();
        });
      });

    new Setting(container)
      .setName("LaTeX engine")
      .setDesc("Used by both PDF export and TikZ rendering.")
      .addDropdown((dropdown) => {
        dropdown
          .addOption("pdflatex", "pdfLaTeX")
          .addOption("lualatex", "LuaLaTeX")
          .addOption("xelatex", "XeLaTeX")
          .setValue(this.plugin.settings.engine)
          .onChange(async (value) => {
            this.plugin.settings.engine = value as TexEngine;
            await this.plugin.saveSettings();
            refreshLivePreviewEditors(this.app);
          });
      });

    new Setting(container)
      .setName("TeX binary folder")
      .setDesc("Optional. Folder that contains pdflatex and latexmk, if they are not on PATH.")
      .addText((text) => {
        text.setPlaceholder("C:\\texlive\\2026\\bin\\windows").setValue(this.plugin.settings.texBinFolder);
        text.onChange(async (value) => {
          this.plugin.settings.texBinFolder = value.trim();
          await this.plugin.saveSettings();
          this.scheduleRefresh();
        });
      });

    new Setting(container)
      .setName("dvisvgm path")
      .setDesc("Optional. Full path to dvisvgm, if it is not on PATH.")
      .addText((text) => {
        text.setPlaceholder("/usr/bin/dvisvgm").setValue(this.plugin.settings.dvisvgmPath);
        text.onChange(async (value) => {
          this.plugin.settings.dvisvgmPath = value.trim();
          await this.plugin.saveSettings();
          this.scheduleRefresh();
        });
      });

    new Setting(container)
      .setName("Extra preamble")
      .setDesc("Added to every exported LaTeX document.")
      .addTextArea((text) => {
        text.setPlaceholder("\\usepackage{siunitx}").setValue(this.plugin.settings.extraPreamble);
        text.inputEl.rows = 4;
        text.inputEl.addClass("tex-notes-expansion-input");
        text.onChange(async (value) => {
          this.plugin.settings.extraPreamble = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(container)
      .setName("Output folder")
      .setDesc("Vault-relative folder for .tex and .pdf output. Leave empty to write beside the note.")
      .addText((text) => {
        text.setPlaceholder("e.g. Build").setValue(this.plugin.settings.outputFolder);
        text.onChange(async (value) => {
          this.plugin.settings.outputFolder = value.trim();
          await this.plugin.saveSettings();
        });
      });

    new Setting(container)
      .setName("Open PDF after compiling")
      .setDesc("Opens the generated PDF in Obsidian when it is inside the vault.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.openPdfAfterCompile).onChange(async (value) => {
          this.plugin.settings.openPdfAfterCompile = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(container)
      .setName("Current note")
      .setDesc("Export or compile the note that is open right now.")
      .addButton((button) =>
        button.setButtonText("Export .tex").onClick(async () => {
          await exportNoteToTex(this.plugin);
        })
      )
      .addButton((button) =>
        button.setButtonText("Compile PDF").setCta().onClick(async () => {
          await compileNoteToPdf(this.plugin);
        })
      );
  }

  private scheduleRefresh(): void {
    if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => {
      this.refreshTimer = null;
      refreshLivePreviewEditors(this.app);
    }, 500);
  }

  private renderAbout(container: HTMLElement): void {
    container.createEl("h2", { text: "About" });

    new Setting(container)
      .setName("Help & syntax")
      .setDesc("Cursor stops, regex triggers, .tex.md notes, TikZ and PDF requirements.")
      .addButton((button) =>
        button.setButtonText("Open help").onClick(() => {
          new HelpModal(this.plugin).open();
        })
      );

    const note = container.createDiv({ cls: "tex-notes-about" });
    note.createEl("p", {
      text: "TeX Notes runs entirely on this computer. Notes are never uploaded. TikZ and PDF features need desktop Obsidian and a local TeX installation; shortcuts work on mobile.",
    });
  }
}

function renderToolChecks(container: HTMLElement, checks: ToolCheck[]): void {
  container.empty();
  for (const check of checks) {
    const row = container.createDiv({ cls: "tex-notes-toolchain-row" });
    const dot = row.createSpan({ cls: "tex-notes-toolchain-dot" });
    dot.addClass(check.available ? "tex-notes-ok" : check.optional ? "tex-notes-warn" : "tex-notes-bad");
    row.createSpan({ cls: "tex-notes-toolchain-name", text: check.name });
    row.createSpan({ cls: "tex-notes-toolchain-detail", text: check.detail });
  }
}
