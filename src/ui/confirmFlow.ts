export interface ConfirmPrompt {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  dangerous?: boolean;
}

export interface ConfirmCallbacks {
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Ask through an injected opener and resolve to true only when the user confirms.
 * Closing the dialog in any other way resolves to false, so callers never wait forever.
 */
export function askForConfirmationWith(
  open: (callbacks: ConfirmCallbacks) => void
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (result: boolean): void => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    open({
      onConfirm: () => settle(true),
      onCancel: () => settle(false),
    });
  });
}
