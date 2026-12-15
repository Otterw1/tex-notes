import { Notice, normalizePath } from "obsidian";
import type TeXNotesPlugin from "../main";
import { ensureFolder } from "./folders";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function now(): string {
  const date = new Date();
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function renderNoteTemplate(template: string, title: string): string {
  return template
    .split("{{title}}")
    .join(title)
    .split("{{date}}")
    .join(today())
    .split("{{time}}")
    .join(now());
}

function uniquePath(plugin: TeXNotesPlugin, folder: string, baseName: string): string {
  const prefix = folder ? `${folder}/` : "";
  let candidate = normalizePath(`${prefix}${baseName}.tex.md`);
  let counter = 1;
  while (plugin.app.vault.getAbstractFileByPath(candidate)) {
    candidate = normalizePath(`${prefix}${baseName} ${counter}.tex.md`);
    counter += 1;
  }
  return candidate;
}

export async function createNewTexNote(plugin: TeXNotesPlugin): Promise<void> {
  try {
    const active = plugin.app.workspace.getActiveFile();
    const folderSetting = plugin.settings.newNoteFolder.trim();
    const folder = folderSetting || active?.parent?.path || "";
    if (folder) await ensureFolder(plugin, folder);

    const path = uniquePath(plugin, folder, "Untitled");
    const fileName = path.split("/").pop() ?? "Untitled.tex.md";
    const title = fileName.replace(/\.tex\.md$/i, "");
    const content = renderNoteTemplate(plugin.settings.newNoteTemplate, title);

    const file = await plugin.app.vault.create(path, content);
    await plugin.app.workspace.getLeaf(false).openFile(file);
    new Notice(`Created ${file.basename}.`, 4000);
  } catch (error) {
    new Notice(`Could not create a TeX note: ${String(error)}`, 8000);
  }
}

