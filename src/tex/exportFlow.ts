export interface OverwritePrompt {
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
}

/** Text for the confirmation shown before an existing output file is replaced. */
export function overwritePrompt(paths: string[]): OverwritePrompt {
  const names = paths.join(" and ");
  if (paths.length === 1) {
    return {
      title: "Overwrite existing file?",
      message: `${names} already exists. Overwriting replaces its contents.`,
      confirmText: "Overwrite",
      cancelText: "Cancel",
    };
  }
  return {
    title: "Overwrite existing files?",
    message: `${names} already exist. Overwriting replaces their contents.`,
    confirmText: "Overwrite",
    cancelText: "Cancel",
  };
}

export interface OverwriteGateHost {
  exists(path: string): Promise<boolean>;
  confirmOverwrite(prompt: OverwritePrompt): Promise<boolean>;
}

/** Ask before existing output files are replaced. Returns true when the command may continue. */
export async function allowOverwrite(host: OverwriteGateHost, paths: string[]): Promise<boolean> {
  const existing: string[] = [];
  for (const path of paths) {
    if (!existing.includes(path) && (await host.exists(path))) existing.push(path);
  }
  if (!existing.length) return true;
  return host.confirmOverwrite(overwritePrompt(existing));
}

export interface ExportHost extends OverwriteGateHost {
  ensureFolder(path: string): Promise<void>;
  writeText(path: string, text: string): Promise<void>;
  notify(message: string, timeout?: number): void;
}

export interface ExportJob {
  notePath: string;
  isTexSource: boolean;
  baseName: string;
  tex: string;
  texPath: string;
  directory: string;
}

export async function runExport(host: ExportHost, job: ExportJob): Promise<void> {
  if (job.isTexSource && job.texPath === job.notePath) {
    host.notify("This note is already a .tex file.");
    return;
  }

  try {
    if (!(await allowOverwrite(host, [job.texPath]))) return;
    if (job.directory) await host.ensureFolder(job.directory);
    await host.writeText(job.texPath, job.tex);
    host.notify(`Exported ${job.baseName}.tex`, 6000);
  } catch (error) {
    host.notify(`Could not export the note: ${String(error)}`, 8000);
  }
}

export interface CompileOutcome {
  ok: boolean;
  pdf?: ArrayBuffer;
  error?: string;
  log: string;
  elapsedMs: number;
}

export interface CompileHost extends ExportHost {
  writeBinary(path: string, contents: ArrayBuffer): Promise<void>;
  compile(tex: string, texPath: string): Promise<CompileOutcome>;
  showCompileFailure(message: string, log: string): void;
  shouldOpenPdf(): boolean;
  openPdf(path: string, sourcePath: string): Promise<void>;
}

export interface CompileJob {
  notePath: string;
  isTexSource: boolean;
  baseName: string;
  tex: string;
  texPath: string;
  pdfPath: string;
  directory: string;
}

function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export async function runCompile(host: CompileHost, job: CompileJob): Promise<void> {
  // A .tex note is its own source, not an existing output file to replace.
  const targets =
    job.isTexSource && job.texPath === job.notePath ? [job.pdfPath] : [job.texPath, job.pdfPath];

  try {
    if (!(await allowOverwrite(host, targets))) return;
  } catch (error) {
    host.notify(`Could not check the output files: ${String(error)}`, 8000);
    return;
  }

  try {
    if (job.directory) await host.ensureFolder(job.directory);
    await host.writeText(job.texPath, job.tex);
  } catch (error) {
    host.notify(`Could not write the .tex file: ${String(error)}`, 8000);
    return;
  }

  let outcome: CompileOutcome | null = null;
  try {
    outcome = await host.compile(job.tex, job.texPath);
  } catch (error) {
    host.notify(`The TeX compiler could not be started: ${String(error)}`, 8000);
  }

  if (!outcome || !outcome.ok || !outcome.pdf) {
    host.showCompileFailure(
      `${outcome?.error ?? "LaTeX failed."} The .tex file was written to ${job.texPath}, so you can inspect it and the log below.`,
      outcome?.log ?? ""
    );
    return;
  }

  try {
    await host.writeBinary(job.pdfPath, outcome.pdf);
    host.notify(`Compiled ${job.baseName}.pdf in ${formatDuration(outcome.elapsedMs)}.`, 6000);

    if (host.shouldOpenPdf()) {
      try {
        await host.openPdf(job.pdfPath, job.notePath);
      } catch {
        // The PDF is still on disk; opening it is a convenience.
      }
    }
  } catch (error) {
    host.notify(`The PDF was built but could not be saved: ${String(error)}`, 8000);
  }
}
