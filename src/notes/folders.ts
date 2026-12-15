import { normalizePath } from "obsidian";
import type TeXNotesPlugin from "../main";

/** Create a vault folder and every missing parent folder. */
export async function ensureFolder(plugin: TeXNotesPlugin, folder: string): Promise<void> {
  const normalized = normalizePath(folder);
  if (!normalized) return;
  let current = "";
  for (const part of normalized.split("/")) {
    current = current ? `${current}/${part}` : part;
    if (!plugin.app.vault.getAbstractFileByPath(current)) {
      await plugin.app.vault.createFolder(current);
    }
  }
}
