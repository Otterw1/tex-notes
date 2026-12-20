import { FuzzySuggestModal, MarkdownView, Notice } from "obsidian";
import type { App, FuzzyMatch, TFile } from "obsidian";
import type TeXNotesPlugin from "../main";
import {
  openSectionPickerWith,
  revealSectionHeading,
  type SectionHeading,
  type SectionNoteView,
  type SectionPickerHost,
  type SectionRevealHost,
} from "../notes/sectionNavigation";

export class SectionPickerModal extends FuzzySuggestModal<SectionHeading> {
  constructor(
    app: App,
    private readonly headings: SectionHeading[],
    private readonly onChooseHeading: (heading: SectionHeading) => void
  ) {
    super(app);
    this.setPlaceholder("Go to section — search headings…");
    this.setInstructions([
      { command: "↵", purpose: "jump to heading" },
      { command: "esc", purpose: "dismiss" },
    ]);
  }

  getItems(): SectionHeading[] {
    return this.headings;
  }

  getItemText(item: SectionHeading): string {
    return `${item.command} ${item.title}`;
  }

  renderSuggestion(match: FuzzyMatch<SectionHeading>, el: HTMLElement): void {
    const heading = match.item;
    el.addClass("tex-notes-suggestion");
    el.createEl("code", { cls: "tex-notes-chip", text: `\\${heading.command}` });

    const body = el.createDiv({ cls: "tex-notes-suggestion-body" });
    body.createEl("div", {
      cls: "tex-notes-suggestion-title",
      text: heading.title || "Untitled section",
    });

    const meta = body.createDiv({ cls: "tex-notes-suggestion-meta" });
    meta.createSpan({ text: `Line ${heading.line + 1}` });
  }

  onChooseItem(item: SectionHeading): void {
    this.onChooseHeading(item);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

function noteView(view: MarkdownView | null): SectionNoteView | null {
  return view as unknown as SectionNoteView | null;
}

function createRevealHost(app: App): SectionRevealHost {
  return {
    activeView: () => noteView(app.workspace.getActiveViewOfType(MarkdownView)),
    openFile: async (file) => {
      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(file as TFile, { active: true });
      if (leaf.view instanceof MarkdownView) return noteView(leaf.view);
      return noteView(app.workspace.getActiveViewOfType(MarkdownView));
    },
  };
}

export async function openSectionPicker(plugin: TeXNotesPlugin): Promise<void> {
  const revealHost = createRevealHost(plugin.app);
  const host: SectionPickerHost = {
    activeView: () => noteView(plugin.app.workspace.getActiveViewOfType(MarkdownView)),
    activeFile: () => plugin.app.workspace.getActiveFile(),
    readFile: (file) => plugin.app.vault.read(file as TFile),
    openPicker: (headings, onChoose) => {
      new SectionPickerModal(plugin.app, headings, onChoose).open();
    },
    reveal: (file, heading) => revealSectionHeading(revealHost, file, heading),
    notify: (message, timeout) => {
      new Notice(message, timeout);
    },
  };
  await openSectionPickerWith(host);
}
