import { App, Modal } from "obsidian";
import { askForConfirmationWith, type ConfirmPrompt } from "./confirmFlow";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  dangerous?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
}

export class ConfirmModal extends Modal {
  private readonly options: ConfirmOptions;
  private confirmed = false;

  constructor(app: App, options: ConfirmOptions) {
    super(app);
    this.options = options;
  }

  onOpen(): void {
    const { contentEl, titleEl, modalEl } = this;
    modalEl.addClass("tex-notes-modal", "tex-notes-confirm-modal");
    titleEl.setText(this.options.title);
    contentEl.createEl("p", { text: this.options.message });

    const buttons = contentEl.createDiv({ cls: "tex-notes-modal-buttons" });
    if (this.options.dangerous) {
      buttons.createEl("button", {
        cls: "mod-warning",
        text: this.options.confirmText ?? "Delete",
      }).addEventListener("click", () => {
        this.confirmed = true;
        void Promise.resolve(this.options.onConfirm())
          .catch((error) => console.error("TeX Notes: confirmation action failed", error))
          .finally(() => this.close());
      });
    } else {
      buttons.createEl("button", {
        cls: "mod-cta",
        text: this.options.confirmText ?? "Confirm",
      }).addEventListener("click", () => {
        this.confirmed = true;
        void Promise.resolve(this.options.onConfirm())
          .catch((error) => console.error("TeX Notes: confirmation action failed", error))
          .finally(() => this.close());
      });
    }

    buttons.createEl("button", { text: this.options.cancelText ?? "Cancel" }).addEventListener("click", () => this.close());
  }

  onClose(): void {
    this.contentEl.empty();
    if (!this.confirmed) this.options.onCancel?.();
  }
}

/** Open a confirmation modal and resolve to true only when the user confirms. */
export function askForConfirmation(app: App, prompt: ConfirmPrompt): Promise<boolean> {
  return askForConfirmationWith(({ onConfirm, onCancel }) => {
    new ConfirmModal(app, { ...prompt, onConfirm, onCancel }).open();
  });
}
