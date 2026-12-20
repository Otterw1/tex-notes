import { expect, test } from "bun:test";
import {
  allowOverwrite,
  overwritePrompt,
  runCompile,
  runExport,
  type CompileHost,
  type CompileOutcome,
  type ExportHost,
  type OverwritePrompt,
} from "../src/tex/exportFlow";

function makeExportHost(options: {
  existing?: string[];
  confirmResult?: boolean;
  failConfirm?: string;
  failWrite?: string;
} = {}) {
  const calls = {
    exists: [] as string[],
    prompts: [] as OverwritePrompt[],
    folders: [] as string[],
    writes: [] as Array<{ path: string; text: string }>,
    notices: [] as Array<{ message: string; timeout?: number }>,
  };
  const existing = new Set(options.existing ?? []);
  const host: ExportHost = {
    exists: async (path) => {
      calls.exists.push(path);
      return existing.has(path);
    },
    confirmOverwrite: async (prompt) => {
      calls.prompts.push(prompt);
      if (options.failConfirm) throw new Error(options.failConfirm);
      return options.confirmResult ?? true;
    },
    ensureFolder: async (path) => {
      calls.folders.push(path);
    },
    writeText: async (path, text) => {
      if (options.failWrite) throw new Error(options.failWrite);
      calls.writes.push({ path, text });
    },
    notify: (message, timeout) => {
      calls.notices.push({ message, timeout });
    },
  };
  return { host, calls };
}

function makeCompileHost(options: {
  existing?: string[];
  confirmResult?: boolean;
  failConfirm?: string;
  failWrite?: string;
  failBinary?: string;
  compileError?: string;
  outcome?: CompileOutcome;
  openPdfAfter?: boolean;
  failOpen?: boolean;
} = {}) {
  const base = makeExportHost(options);
  const calls = {
    ...base.calls,
    binaries: [] as Array<{ path: string; bytes: ArrayBuffer }>,
    compiles: [] as Array<{ tex: string; texPath: string }>,
    failures: [] as Array<{ message: string; log: string }>,
    opened: [] as Array<{ path: string; sourcePath: string }>,
  };
  const host: CompileHost = {
    ...base.host,
    writeBinary: async (path, bytes) => {
      if (options.failBinary) throw new Error(options.failBinary);
      calls.binaries.push({ path, bytes });
    },
    compile: async (tex, texPath) => {
      calls.compiles.push({ tex, texPath });
      if (options.compileError) throw new Error(options.compileError);
      return options.outcome ?? { ok: true, pdf: new ArrayBuffer(4), log: "", elapsedMs: 250 };
    },
    showCompileFailure: (message, log) => {
      calls.failures.push({ message, log });
    },
    shouldOpenPdf: () => options.openPdfAfter ?? false,
    openPdf: async (path, sourcePath) => {
      if (options.failOpen) throw new Error("cannot open PDF");
      calls.opened.push({ path, sourcePath });
    },
  };
  return { host, calls };
}

function exportJob(overrides: Partial<Parameters<typeof runExport>[1]> = {}) {
  return {
    notePath: "Notes/Waves.tex.md",
    isTexSource: false,
    baseName: "Waves",
    tex: "\\documentclass{article}",
    texPath: "Notes/Waves.tex",
    directory: "Notes",
    ...overrides,
  };
}

function compileJob(overrides: Partial<Parameters<typeof runCompile>[1]> = {}) {
  return {
    notePath: "Notes/Waves.tex.md",
    isTexSource: false,
    baseName: "Waves",
    tex: "\\documentclass{article}",
    texPath: "Notes/Waves.tex",
    pdfPath: "Notes/Waves.pdf",
    directory: "Notes",
    ...overrides,
  };
}

test("overwritePrompt names one existing file", () => {
  expect(overwritePrompt(["Notes/Waves.tex"])).toEqual({
    title: "Overwrite existing file?",
    message: "Notes/Waves.tex already exists. Overwriting replaces its contents.",
    confirmText: "Overwrite",
    cancelText: "Cancel",
  });
});

test("overwritePrompt lists several existing files", () => {
  expect(overwritePrompt(["Notes/Waves.tex", "Notes/Waves.pdf"])).toEqual({
    title: "Overwrite existing files?",
    message: "Notes/Waves.tex and Notes/Waves.pdf already exist. Overwriting replaces their contents.",
    confirmText: "Overwrite",
    cancelText: "Cancel",
  });
});

test("allowOverwrite skips the confirmation when no target exists", async () => {
  const { host, calls } = makeExportHost();
  expect(await allowOverwrite(host, ["Notes/Waves.tex", "Notes/Waves.pdf"])).toBe(true);
  expect(calls.prompts).toEqual([]);
});

test("allowOverwrite asks once with only the existing targets", async () => {
  const { host, calls } = makeExportHost({ existing: ["Notes/Waves.pdf"] });
  expect(await allowOverwrite(host, ["Notes/Waves.tex", "Notes/Waves.pdf"])).toBe(true);
  expect(calls.prompts).toHaveLength(1);
  expect(calls.prompts[0].message).toBe(
    "Notes/Waves.pdf already exists. Overwriting replaces its contents."
  );
});

test("export writes a new .tex without asking", async () => {
  const { host, calls } = makeExportHost();

  await runExport(host, exportJob());

  expect(calls.exists).toEqual(["Notes/Waves.tex"]);
  expect(calls.prompts).toEqual([]);
  expect(calls.folders).toEqual(["Notes"]);
  expect(calls.writes).toEqual([{ path: "Notes/Waves.tex", text: "\\documentclass{article}" }]);
  expect(calls.notices).toEqual([{ message: "Exported Waves.tex", timeout: 6000 }]);
});

test("export asks before it replaces an existing .tex", async () => {
  const { host, calls } = makeExportHost({ existing: ["Notes/Waves.tex"] });

  await runExport(host, exportJob());

  expect(calls.prompts).toHaveLength(1);
  expect(calls.prompts[0].message).toBe(
    "Notes/Waves.tex already exists. Overwriting replaces its contents."
  );
  expect(calls.writes).toEqual([{ path: "Notes/Waves.tex", text: "\\documentclass{article}" }]);
  expect(calls.notices).toEqual([{ message: "Exported Waves.tex", timeout: 6000 }]);
});

test("export keeps the existing .tex when the confirmation is cancelled", async () => {
  const { host, calls } = makeExportHost({
    existing: ["Notes/Waves.tex"],
    confirmResult: false,
  });

  await runExport(host, exportJob());

  expect(calls.prompts).toHaveLength(1);
  expect(calls.folders).toEqual([]);
  expect(calls.writes).toEqual([]);
  expect(calls.notices).toEqual([]);
});

test("export refuses to replace the .tex note itself", async () => {
  const { host, calls } = makeExportHost({ existing: ["Notes/Waves.tex"] });

  await runExport(
    host,
    exportJob({ notePath: "Notes/Waves.tex", isTexSource: true, texPath: "Notes/Waves.tex" })
  );

  expect(calls.exists).toEqual([]);
  expect(calls.prompts).toEqual([]);
  expect(calls.writes).toEqual([]);
  expect(calls.notices).toEqual([{ message: "This note is already a .tex file.", timeout: undefined }]);
});

test("export asks when a .tex note writes to another folder", async () => {
  const { host, calls } = makeExportHost({ existing: ["Build/Waves.tex"] });

  await runExport(
    host,
    exportJob({
      notePath: "Notes/Waves.tex",
      isTexSource: true,
      texPath: "Build/Waves.tex",
      directory: "Build",
    })
  );

  expect(calls.prompts).toHaveLength(1);
  expect(calls.prompts[0].message).toBe(
    "Build/Waves.tex already exists. Overwriting replaces its contents."
  );
  expect(calls.writes).toEqual([{ path: "Build/Waves.tex", text: "\\documentclass{article}" }]);
});

test("export reports a write failure", async () => {
  const { host, calls } = makeExportHost({ failWrite: "disk full" });

  await runExport(host, exportJob());

  expect(calls.writes).toEqual([]);
  expect(calls.notices).toEqual([
    { message: "Could not export the note: Error: disk full", timeout: 8000 },
  ]);
});

test("export reports a failed confirmation", async () => {
  const { host, calls } = makeExportHost({
    existing: ["Notes/Waves.tex"],
    failConfirm: "modal failed",
  });

  await runExport(host, exportJob());

  expect(calls.writes).toEqual([]);
  expect(calls.notices).toEqual([
    { message: "Could not export the note: Error: modal failed", timeout: 8000 },
  ]);
});

test("compile writes the .tex, compiles and saves the PDF without asking for new files", async () => {
  const { host, calls } = makeCompileHost();

  await runCompile(host, compileJob());

  expect(calls.exists).toEqual(["Notes/Waves.tex", "Notes/Waves.pdf"]);
  expect(calls.prompts).toEqual([]);
  expect(calls.folders).toEqual(["Notes"]);
  expect(calls.writes).toEqual([{ path: "Notes/Waves.tex", text: "\\documentclass{article}" }]);
  expect(calls.compiles).toEqual([
    { tex: "\\documentclass{article}", texPath: "Notes/Waves.tex" },
  ]);
  expect(calls.binaries).toHaveLength(1);
  expect(calls.binaries[0].path).toBe("Notes/Waves.pdf");
  expect(calls.notices).toEqual([{ message: "Compiled Waves.pdf in 250 ms.", timeout: 6000 }]);
  expect(calls.opened).toEqual([]);
});

test("compile opens the PDF after compiling when the setting is on", async () => {
  const { host, calls } = makeCompileHost({ openPdfAfter: true });

  await runCompile(host, compileJob());

  expect(calls.opened).toEqual([
    { path: "Notes/Waves.pdf", sourcePath: "Notes/Waves.tex.md" },
  ]);
});

test("compile asks when only the .tex exists", async () => {
  const { host, calls } = makeCompileHost({ existing: ["Notes/Waves.tex"] });

  await runCompile(host, compileJob());

  expect(calls.prompts).toHaveLength(1);
  expect(calls.prompts[0].message).toBe(
    "Notes/Waves.tex already exists. Overwriting replaces its contents."
  );
  expect(calls.writes).toHaveLength(1);
  expect(calls.binaries).toHaveLength(1);
});

test("compile asks when only the .pdf exists", async () => {
  const { host, calls } = makeCompileHost({ existing: ["Notes/Waves.pdf"] });

  await runCompile(host, compileJob());

  expect(calls.prompts).toHaveLength(1);
  expect(calls.prompts[0].message).toBe(
    "Notes/Waves.pdf already exists. Overwriting replaces its contents."
  );
  expect(calls.writes).toHaveLength(1);
  expect(calls.binaries).toHaveLength(1);
});

test("compile asks once when both the .tex and .pdf exist", async () => {
  const { host, calls } = makeCompileHost({
    existing: ["Notes/Waves.tex", "Notes/Waves.pdf"],
  });

  await runCompile(host, compileJob());

  expect(calls.prompts).toHaveLength(1);
  expect(calls.prompts[0]).toEqual({
    title: "Overwrite existing files?",
    message: "Notes/Waves.tex and Notes/Waves.pdf already exist. Overwriting replaces their contents.",
    confirmText: "Overwrite",
    cancelText: "Cancel",
  });
  expect(calls.writes).toHaveLength(1);
  expect(calls.compiles).toHaveLength(1);
  expect(calls.binaries).toHaveLength(1);
});

test("compile stops before writing or compiling when the confirmation is cancelled", async () => {
  const { host, calls } = makeCompileHost({
    existing: ["Notes/Waves.tex", "Notes/Waves.pdf"],
    confirmResult: false,
  });

  await runCompile(host, compileJob());

  expect(calls.prompts).toHaveLength(1);
  expect(calls.folders).toEqual([]);
  expect(calls.writes).toEqual([]);
  expect(calls.compiles).toEqual([]);
  expect(calls.binaries).toEqual([]);
  expect(calls.notices).toEqual([]);
});

test("compile of a .tex note does not ask about the note itself", async () => {
  const { host, calls } = makeCompileHost({ existing: ["Notes/Waves.tex"] });

  await runCompile(
    host,
    compileJob({ notePath: "Notes/Waves.tex", isTexSource: true })
  );

  expect(calls.exists).toEqual(["Notes/Waves.pdf"]);
  expect(calls.prompts).toEqual([]);
  expect(calls.writes).toEqual([{ path: "Notes/Waves.tex", text: "\\documentclass{article}" }]);
  expect(calls.compiles).toHaveLength(1);
});

test("compile of a .tex note still asks before it replaces an existing PDF", async () => {
  const { host, calls } = makeCompileHost({
    existing: ["Notes/Waves.tex", "Notes/Waves.pdf"],
  });

  await runCompile(
    host,
    compileJob({ notePath: "Notes/Waves.tex", isTexSource: true })
  );

  expect(calls.exists).toEqual(["Notes/Waves.pdf"]);
  expect(calls.prompts).toHaveLength(1);
  expect(calls.prompts[0].message).toBe(
    "Notes/Waves.pdf already exists. Overwriting replaces its contents."
  );
  expect(calls.binaries).toHaveLength(1);
});

test("compile asks when a .tex note writes to another folder", async () => {
  const { host, calls } = makeCompileHost({
    existing: ["Build/Waves.tex", "Build/Waves.pdf"],
  });

  await runCompile(
    host,
    compileJob({
      notePath: "Notes/Waves.tex",
      isTexSource: true,
      texPath: "Build/Waves.tex",
      pdfPath: "Build/Waves.pdf",
      directory: "Build",
    })
  );

  expect(calls.prompts).toHaveLength(1);
  expect(calls.prompts[0].message).toBe(
    "Build/Waves.tex and Build/Waves.pdf already exist. Overwriting replaces their contents."
  );
});

test("compile reports a failed output check", async () => {
  const { host, calls } = makeCompileHost();
  host.exists = async () => {
    throw new Error("adapter offline");
  };

  await runCompile(host, compileJob());

  expect(calls.writes).toEqual([]);
  expect(calls.compiles).toEqual([]);
  expect(calls.notices).toEqual([
    { message: "Could not check the output files: Error: adapter offline", timeout: 8000 },
  ]);
});

test("compile reports a failed .tex write", async () => {
  const { host, calls } = makeCompileHost({ failWrite: "read-only vault" });

  await runCompile(host, compileJob());

  expect(calls.compiles).toEqual([]);
  expect(calls.notices).toEqual([
    { message: "Could not write the .tex file: Error: read-only vault", timeout: 8000 },
  ]);
});

test("compile shows the failure modal when LaTeX fails", async () => {
  const { host, calls } = makeCompileHost({
    outcome: { ok: false, error: "LaTeX failed: ! bad", log: "! bad", elapsedMs: 40 },
  });

  await runCompile(host, compileJob());

  expect(calls.binaries).toEqual([]);
  expect(calls.failures).toEqual([
    {
      message:
        "LaTeX failed: ! bad The .tex file was written to Notes/Waves.tex, so you can inspect it and the log below.",
      log: "! bad",
    },
  ]);
});

test("compile reports a compiler that cannot start and shows the failure modal", async () => {
  const { host, calls } = makeCompileHost({ compileError: "no engine" });

  await runCompile(host, compileJob());

  expect(calls.notices).toEqual([
    { message: "The TeX compiler could not be started: Error: no engine", timeout: 8000 },
  ]);
  expect(calls.failures).toEqual([
    {
      message:
        "LaTeX failed. The .tex file was written to Notes/Waves.tex, so you can inspect it and the log below.",
      log: "",
    },
  ]);
});

test("compile reports a failed PDF save", async () => {
  const { host, calls } = makeCompileHost({ failBinary: "disk full" });

  await runCompile(host, compileJob());

  expect(calls.notices).toEqual([
    { message: "The PDF was built but could not be saved: Error: disk full", timeout: 8000 },
  ]);
});

test("compile keeps the saved PDF when opening it fails", async () => {
  const { host, calls } = makeCompileHost({ openPdfAfter: true, failOpen: true });

  await runCompile(host, compileJob());

  expect(calls.binaries).toHaveLength(1);
  expect(calls.notices).toEqual([{ message: "Compiled Waves.pdf in 250 ms.", timeout: 6000 }]);
});

test("compile formats durations of one second or more", async () => {
  const { host, calls } = makeCompileHost({
    outcome: { ok: true, pdf: new ArrayBuffer(1), log: "", elapsedMs: 1250 },
  });

  await runCompile(host, compileJob());

  expect(calls.notices).toEqual([{ message: "Compiled Waves.pdf in 1.3 s.", timeout: 6000 }]);
});
