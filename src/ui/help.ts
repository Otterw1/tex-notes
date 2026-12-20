import { Modal, setIcon } from "obsidian";
import type TeXNotesPlugin from "../main";
import { SnippetEditorModal } from "./snippetEditor";
import { openSnippetPicker } from "./picker";

export class HelpModal extends Modal {
  private readonly plugin: TeXNotesPlugin;

  constructor(plugin: TeXNotesPlugin) {
    super(plugin.app);
    this.plugin = plugin;
  }

  onOpen(): void {
    const { contentEl, titleEl, modalEl } = this;
    modalEl.addClass("tex-notes-modal", "tex-notes-help-modal");
    titleEl.setText("TeX Notes help");

    contentEl.createEl("p", {
      cls: "tex-notes-help-lead",
      text: "Write LaTeX-flavoured notes that Obsidian renders today and that LaTeX can compile tomorrow.",
    });

    section(contentEl, "The two ways to write a shortcut", [
      "Select the LaTeX you want to reuse, then run “Create LaTeX shortcut from selection” (command palette or right-click). Give it a trigger such as sec or eq.",
      "Open Settings → TeX Notes → Add shortcut and write the expansion by hand. Expansions can be one command, a math block or an entire section.",
    ]);

    const quick = contentEl.createDiv({ cls: "tex-notes-help-actions" });
    quick.createEl("button", { cls: "mod-cta", text: "Create a shortcut…" }).addEventListener("click", () => {
      this.close();
      new SnippetEditorModal(this.plugin).open();
    });
    quick.createEl("button", { text: "Browse shortcuts…" }).addEventListener("click", () => {
      this.close();
      openSnippetPicker(this.plugin);
    });

    section(contentEl, "How expansion works", [
      "Tab shortcuts: type the trigger and press Tab. Tab then cycles through the shortcut’s cursor stops.",
      "Auto shortcuts: type the trigger and then a delimiter (space, punctuation, closing bracket). The delimiter is kept.",
      "Math-only shortcuts never fire in prose; text-only shortcuts never fire inside $…$.",
      "Shift-Tab goes back a stop. Escape ends the shortcut.",
    ]);

    section(contentEl, "Cursor stops", [
      "$0, $1 … the lowest number is visited first. $1, $2 alone are empty caret stops.",
      "${1:default} selects “default” so you can overwrite it immediately.",
      "${VISUAL} is replaced by the selected text — useful for wrapper shortcuts.",
      "[[1]] inserts a regex capture group when the shortcut uses a regex trigger.",
    ]);

    const example = contentEl.createEl("pre", { cls: "tex-notes-help-code" });
    example.createEl("code", {
      text: [
        "trigger: sec        mode: text     expand: Tab",
        "expansion:",
        "\\section{${0:Introduction}}",
        "",
        "$1",
        "",
        "Then type  sec  + Tab  to get a complete section.",
      ].join("\n"),
    });

    section(contentEl, ".tex.md notes", [
      "Use “New TeX note (.tex.md)” from the ribbon or command palette. The filename ends in .tex.md, so Obsidian indexes and renders it as a normal Markdown note.",
      "Markdown headings, lists, links and $math$ all keep working. LaTeX section commands are shown as headings and LaTeX math environments are rendered in both reading view and live preview.",
      "Theorem, lemma, corollary, definition, example, proof and abstract environments render as labelled blocks. Add an optional [Title]; numbered environments share one counter, and proof ends with a QED mark. Blocks may span several paragraphs and contain display math environments.",
      "Use “Go to section” to jump to any \\section, \\subsection or other section command in the note. It lists headings in source order and skips headings in code, math and theorem blocks.",
      "To produce a real LaTeX file or PDF, use “Export note to .tex” or “Compile note to PDF”. The Markdown-to-LaTeX conversion runs locally. If an output file already exists, TeX Notes asks before it replaces the file; a .tex note compiled in place counts as the source, not an output.",
    ]);

    section(contentEl, "LaTeX in any Markdown note", [
      "Use §inline math§ or §§display math§§ in any Markdown note, not only a .tex.md note. The delimiters are rendered by TeX Notes, so they are useful when $ is already used by a template or another plugin.",
      "Shortcuts expand inside §…§ just as they do inside $…$. Exporting a note converts §…§ to $…$ and §§…§§ to $$…$$.",
      "Inline §…§ stays on one line; §§…§§ can span multiple lines. Live preview and export keep blank lines inside a block; reading view treats a blank line as a new paragraph, so keep a §§ block in one paragraph there.",
    ]);

    section(contentEl, "TikZ and PDF", [
      "TikZ code blocks are compiled with your own TeX installation, then converted to SVG with dvisvgm. Nothing is uploaded.",
      "PDF export needs desktop Obsidian with pdflatex (or lualatex/xelatex), latexmk (recommended) and dvisvgm on PATH. Set a custom TeX folder in settings if they are installed elsewhere.",
      "The first TikZ render is slower; results are cached in the plugin folder.",
    ]);

    const commands = contentEl.createDiv({ cls: "tex-notes-help-commands" });
    commands.createEl("div", { cls: "tex-notes-help-commands-title", text: "Commands" });
    const list: Array<[string, string]> = [
      ["New TeX note (.tex.md)", "Create a note that Obsidian renders and LaTeX can compile."],
      ["Insert LaTeX shortcut", "Searchable palette of every enabled shortcut."],
      ["Go to section", "Jump to a section heading in the current .tex.md note."],
      ["Create LaTeX shortcut from selection", "Turn any LaTeX into a reusable Tab trigger."],
      ["Export note to .tex", "Convert the current Markdown note into a standalone .tex document."],
      ["Compile note to PDF", "Export and run your local TeX compiler."],
      ["Clear TikZ render cache", "Force diagrams to be rebuilt."],
    ];
    for (const [name, description] of list) {
      const row = commands.createDiv({ cls: "tex-notes-help-command" });
      row.createEl("kbd", { text: name });
      row.createEl("span", { text: description });
    }

    const footer = contentEl.createDiv({ cls: "tex-notes-help-footer" });
    const icon = footer.createSpan({ cls: "tex-notes-help-footer-icon" });
    setIcon(icon, "shield-check");
    footer.createSpan({
      text: "Everything runs on this computer. TeX Notes never sends note content anywhere.",
    });

    const buttons = contentEl.createDiv({ cls: "tex-notes-modal-buttons" });
    buttons.createEl("button", { cls: "mod-cta", text: "Got it" }).addEventListener("click", () => this.close());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

function section(parent: HTMLElement, title: string, paragraphs: string[]): void {
  const sectionEl = parent.createDiv({ cls: "tex-notes-help-section" });
  sectionEl.createEl("h3", { text: title });
  for (const paragraph of paragraphs) {
    sectionEl.createEl("p", { text: paragraph });
  }
}
