import { App, FileSystemAdapter, MarkdownView, Notice, normalizePath, TFile } from "obsidian";
import type TeXNotesPlugin from "../main";
import { LogModal } from "../ui/log";
import { askForConfirmation } from "../ui/confirm";
import { ensureFolder } from "../notes/folders";
import { markdownToLatex } from "./convert";
import { compilePdf } from "./tools";
import {
  runCompile,
  runExport,
  type CompileHost,
  type CompileOutcome,
  type ExportHost,
  type OverwritePrompt,
} from "./exportFlow";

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

function confirmOverwrite(app: App, prompt: OverwritePrompt): Promise<boolean> {
  return askForConfirmation(app, { ...prompt, dangerous: true });
}

function createExportHost(plugin: TeXNotesPlugin): ExportHost {
  return {
    exists: (path) => plugin.app.vault.adapter.exists(path),
    confirmOverwrite: (prompt) => confirmOverwrite(plugin.app, prompt),
    ensureFolder: (path) => ensureFolder(plugin, path),
    writeText: (path, text) => plugin.app.vault.adapter.write(path, text),
    notify: (message, timeout) => {
      new Notice(message, timeout);
    },
  };
}

function createCompileHost(plugin: TeXNotesPlugin, note: ActiveNote): CompileHost {
  return {
    ...createExportHost(plugin),
    writeBinary: (path, contents) => plugin.app.vault.adapter.writeBinary(path, contents),
    compile: async (tex, texPath) => {
      const progress = new Notice("Compiling PDF…", 0);
      try {
        const absoluteTex = absoluteVaultPath(plugin, texPath);
        const noteFolder = note.file.parent?.path ?? "";
        const absoluteNoteFolder = absoluteVaultPath(plugin, noteFolder === "/" ? "" : noteFolder);
        const result = await compilePdf(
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
        const outcome: CompileOutcome = {
          ok: result.ok,
          error: result.error,
          log: result.log,
          elapsedMs: result.elapsedMs,
          pdf: result.pdf
            ? (result.pdf.buffer.slice(
                result.pdf.byteOffset,
                result.pdf.byteOffset + result.pdf.byteLength
              ) as ArrayBuffer)
            : undefined,
        };
        return outcome;
      } finally {
        progress.hide();
      }
    },
    showCompileFailure: (message, log) => {
      new LogModal(plugin.app, {
        title: "PDF compilation failed",
        message,
        log,
      }).open();
    },
    shouldOpenPdf: () => plugin.settings.openPdfAfterCompile,
    openPdf: async (path, sourcePath) => {
      await plugin.app.workspace.openLinkText(path, sourcePath, true);
    },
  };
}

export async function exportNoteToTex(plugin: TeXNotesPlugin): Promise<void> {
  const note = await getActiveNote(plugin);
  if (!note) return;

  let tex: string;
  try {
    tex = texSource(plugin, note);
  } catch (error) {
    new Notice(`Could not export the note: ${String(error)}`, 8000);
    return;
  }

  await runExport(createExportHost(plugin), {
    notePath: note.file.path,
    isTexSource: note.file.extension === "tex",
    baseName: noteBaseName(note.file),
    tex,
    texPath: outputPath(plugin, note.file, ".tex"),
    directory: outputDirectory(plugin, note.file),
  });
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

  await runCompile(createCompileHost(plugin, note), {
    notePath: note.file.path,
    isTexSource: note.file.extension === "tex",
    baseName: noteBaseName(note.file),
    tex,
    texPath: outputPath(plugin, note.file, ".tex"),
    pdfPath: outputPath(plugin, note.file, ".pdf"),
    directory: outputDirectory(plugin, note.file),
  });
}
