import { expect, test } from "bun:test";
import { askForConfirmationWith, type ConfirmCallbacks } from "../src/ui/confirmFlow";

test("confirmation resolves true when the user confirms", async () => {
  const seen: ConfirmCallbacks[] = [];
  const result = askForConfirmationWith((callbacks) => {
    seen.push(callbacks);
  });

  seen[0].onConfirm();

  expect(await result).toBe(true);
});

test("confirmation resolves false when the dialog closes without confirming", async () => {
  const seen: ConfirmCallbacks[] = [];
  const result = askForConfirmationWith((callbacks) => {
    seen.push(callbacks);
  });

  seen[0].onCancel();

  expect(await result).toBe(false);
});

test("confirmation settles once when confirm and cancel both fire", async () => {
  const seen: ConfirmCallbacks[] = [];
  const result = askForConfirmationWith((callbacks) => {
    seen.push(callbacks);
  });

  seen[0].onConfirm();
  seen[0].onCancel();

  expect(await result).toBe(true);
});
