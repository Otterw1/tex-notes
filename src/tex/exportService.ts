import { FileSystemAdapter, MarkdownView, Notice, normalizePath, TFile } from "obsidian";
import type TeXNotesPlugin from "../main";
import { LogModal } from "../ui/log";
import { ensureFolder } from "../notes/folders";
import { markdownToLatex } from "./convert";
import { compilePdf } from "./tools";

interface ActiveNote {
  file: TFile;
  markdown: string;
}

async function getActiveNote(plugin: TeXNotesPlugin): Promise<ActiveNote | null> {
  const view = plugin.app.workspace.getActiveViewOfType(MarkdownView);
  if (view?.file && view.editor) {
    return { file: view.file, markdown: view.editor.getValue() };
  }

  const file = plugin.app.workspace.getActiveFile();
  if (!file) {
    new Notice("Open a note first.");
    return null;
  }
  if (file.extension !== "md" && file.extension !== "tex") {
    new Notice("TeX Notes can export Markdown and .tex notes.");
    return null;
  }
  return { file, markdown: await plugin.app.vault.read(file) };
}

function noteBaseName(file: TFile): string {
  return file.basename.replace(/\.tex$/i, "");
}

function outputDirectory(plugin: TeXNotesPlugin, file: TFile): string {
  return plugin.settings.outputFolder.trim() || file.parent?.path || "";
}

function outputPath(plugin: TeXNotesPlugin, file: TFile, extension: string): string {
  const directory = outputDirectory(plugin, file);
  const name = `${noteBaseName(file)}${extension}`;
  return normalizePath(directory ? `${directory}/${name}` : name);
}


function absoluteVaultPath(plugin: TeXNotesPlugin, relative: string): string | null {
  try {
    const adapter = plugin.app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) return null;
    const path = (window as unknown as { require?: (name: string) => any }).require?.("path");
    if (!path) return null;
    return relative ? path.join(adapter.getBasePath(), relative) : adapter.getBasePath();
  } catch {
    return null;
  }
}

function texSource(plugin: TeXNotesPlugin, note: ActiveNote): string {
  if (note.file.extension === "tex") return note.markdown;
  const resolveImagePath = (target: string): string | null => {
    const image = plugin.app.metadataCache.getFirstLinkpathDest(target, note.file.path);
    return image ? absoluteVaultPath(plugin, image.path) : null;
  };
  return markdownToLatex(note.markdown, {
    documentClass: plugin.settings.documentClass,
    fontSize: plugin.settings.fontSize,
    margin: plugin.settings.margin,
    extraPreamble: plugin.settings.extraPreamble,
    engine: plugin.settings.engine,
    title: noteBaseName(note.file),
    resolveImagePath,
  });
}

function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export async function exportNoteToTex(plugin: TeXNotesPlugin): Promise<void> {
  const note = await getActiveNote(plugin);
  if (!note) return;

  try {
    const tex = texSource(plugin, note);
    const path = outputPath(plugin, note.file, ".tex");
    if (note.file.extension === "tex" && path === note.file.path) {
      new Notice("This note is already a .tex file.");
      return;
    }

    const directory = outputDirectory(plugin, note.file);
    if (directory) await ensureFolder(plugin, directory);
    await plugin.app.vault.adapter.write(path, tex);
    new Notice(`Exported ${noteBaseName(note.file)}.tex`, 6000);
  } catch (error) {
    new Notice(`Could not export the note: ${String(error)}`, 8000);
  }
}

export async function compileNoteToPdf(plugin: TeXNotesPlugin): Promise<void> {
  const note = await getActiveNote(plugin);
  if (!note) return;

  let tex: string;
  try {
    tex = texSource(plugin, note);
  } catch (error) {
    new Notice(`Could not convert the note to LaTeX: ${String(error)}`, 8000);
    return;
  }

  const texPath = outputPath(plugin, note.file, ".tex");
  const pdfPath = outputPath(plugin, note.file, ".pdf");
  const directory = outputDirectory(plugin, note.file);

  try {
    if (directory) await ensureFolder(plugin, directory);
    await plugin.app.vault.adapter.write(texPath, tex);
  } catch (error) {
    new Notice(`Could not write the .tex file: ${String(error)}`, 8000);
    return;
  }

  const progress = new Notice("Compiling PDF…", 0);
  let result: Awaited<ReturnType<typeof compilePdf>> | null = null;
  try {
    const absoluteTex = absoluteVaultPath(plugin, texPath);
    const noteFolder = note.file.parent?.path ?? "";
    const absoluteNoteFolder = absoluteVaultPath(plugin, noteFolder === "/" ? "" : noteFolder);
    result = await compilePdf(
      tex,
      {
        engine: plugin.settings.engine,
        texBinFolder: plugin.settings.texBinFolder,
        dvisvgmPath: plugin.settings.dvisvgmPath,
      },
      absoluteTex
        ? { texPath: absoluteTex, workingDirectory: absoluteNoteFolder ?? undefined }
        : {}
    );
  } catch (error) {
    new Notice(`The TeX compiler could not be started: ${String(error)}`, 8000);
  } finally {
    progress.hide();
  }

  if (!result || !result.ok || !result.pdf) {
    new LogModal(plugin.app, {
      title: "PDF compilation failed",
      message: `${result?.error ?? "LaTeX failed."} The .tex file was written to ${texPath}, so you can inspect it and the log below.`,
      log: result?.log ?? "",
    }).open();
    return;
  }

  try {
    const buffer = result.pdf.buffer.slice(result.pdf.byteOffset, result.pdf.byteOffset + result.pdf.byteLength) as ArrayBuffer;
    await plugin.app.vault.adapter.writeBinary(pdfPath, buffer);
    new Notice(`Compiled ${noteBaseName(note.file)}.pdf in ${formatDuration(result.elapsedMs)}.`, 6000);

    if (plugin.settings.openPdfAfterCompile) {
      try {
        await plugin.app.workspace.openLinkText(pdfPath, note.file.path, true);
      } catch {
        // The PDF is still on disk; opening it is a convenience.
      }
    }
  } catch (error) {
    new Notice(`The PDF was built but could not be saved: ${String(error)}`, 8000);
  }
}
