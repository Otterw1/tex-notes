import { App, Modal, Notice } from "obsidian";

export interface LogAction {
  label: string;
  cta?: boolean;
  onClick: () => void | Promise<void>;
}

export interface LogModalOptions {
  title: string;
  message?: string;
  log: string;
  actions?: LogAction[];
}

export class LogModal extends Modal {
  private readonly options: LogModalOptions;

  constructor(app: App, options: LogModalOptions) {
    super(app);
    this.options = options;
  }

  onOpen(): void {
    const { contentEl, titleEl, modalEl } = this;
    modalEl.addClass("tex-notes-modal", "tex-notes-log-modal");
    titleEl.setText(this.options.title);

    if (this.options.message) {
      contentEl.createEl("p", { cls: "tex-notes-log-message", text: this.options.message });
    }

    const pre = contentEl.createEl("pre", { cls: "tex-notes-log" });
    pre.createEl("code", { text: this.options.log || "No compiler output was produced." });

    const buttons = contentEl.createDiv({ cls: "tex-notes-modal-buttons" });

    for (const action of this.options.actions ?? []) {
      buttons.createEl("button", { cls: action.cta ? "mod-cta" : "", text: action.label }).addEventListener("click", () => {
        void Promise.resolve(action.onClick()).finally(() => this.close());
      });
    }

    buttons.createEl("button", { text: "Copy log" }).addEventListener("click", () => {
      void navigator.clipboard.writeText(this.options.log).then(
        () => new Notice("Compiler log copied."),
        () => new Notice("Could not copy the log.")
      );
    });

    buttons.createEl("button", { text: "Close" }).addEventListener("click", () => this.close());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
