import { Platform } from "obsidian";

export type TexEngine = "pdflatex" | "lualatex" | "xelatex";

export interface ToolchainConfig {
  engine: TexEngine;
  texBinFolder: string;
  dvisvgmPath: string;
}

export interface ToolCheck {
  name: string;
  binary: string;
  available: boolean;
  detail: string;
  optional?: boolean;
}

export interface CompileResult {
  ok: boolean;
  pdf?: Uint8Array;
  log: string;
  error?: string;
  elapsedMs: number;
}

export interface CompileOptions {
  /** Compile this .tex file instead of writing a temporary main.tex. */
  texPath?: string;
  /** Directory that relative images, \\input files and .bib files resolve from. */
  workingDirectory?: string;
  timeoutMs?: number;
}

export interface SvgResult {
  ok: boolean;
  svg?: string;
  log: string;
  error?: string;
}

interface RunResult {
  code: number;
  output: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function nodeRequire(): any {
  const candidate = (window as any).require;
  if (typeof candidate !== "function") {
    throw new Error("Node integration is not available in this environment.");
  }
  return candidate;
}

function isDesktop(): boolean {
  return Platform.isDesktopApp;
}

function resolveBinary(name: string, folder: string): string {
  if (!folder) return name;
  try {
    const path = nodeRequire()("path");
    const fs = nodeRequire()("fs");
    const platform = nodeRequire()("os").platform();
    const extensions = platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
    for (const extension of extensions) {
      const candidate = path.join(folder, `${name}${extension}`);
      if (fs.existsSync(candidate)) return candidate;
    }
    return path.join(folder, name);
  } catch {
    return name;
  }
}

function configKey(config: ToolchainConfig): string {
  return `${config.engine}|${config.texBinFolder}|${config.dvisvgmPath}`;
}

const checkCache = new Map<string, ToolCheck[]>();

function runTool(
  command: string,
  args: string[],
  config: ToolchainConfig,
  cwd?: string,
  timeoutMs = 60000
): Promise<RunResult> {
  return new Promise((resolve) => {
    let childProcess: any;
    let pathModule: any;
    try {
      childProcess = nodeRequire()("child_process");
      pathModule = nodeRequire()("path");
    } catch (error) {
      resolve({ code: 127, output: String(error) });
      return;
    }

    const processModule = (() => {
      try {
        return nodeRequire()("process");
      } catch {
        return (window as any).process;
      }
    })();
    const env = processModule?.env ? { ...processModule.env } : undefined;
    if (env && config.texBinFolder) {
      const originalPath = env.PATH ?? env.Path ?? "";
      for (const key of Object.keys(env)) {
        if (key.toLowerCase() === "path") delete env[key];
      }
      env.PATH = `${config.texBinFolder}${pathModule.delimiter}${originalPath}`;
    }

    childProcess.execFile(
      command,
      args,
      {
        cwd,
        env,
        timeout: timeoutMs,
        maxBuffer: 32 * 1024 * 1024,
        windowsHide: true,
      },
      (error: any, stdout: string, stderr: string) => {
        const rawCode = error?.code;
        const code = typeof rawCode === "number" ? rawCode : rawCode ? 1 : 0;
        let output = `${stdout ?? ""}${stderr ?? ""}`.trim();
        if (!output && error?.message) output = String(error.message);
        if (error?.killed) output = `${output}\nCommand timed out after ${Math.round(timeoutMs / 1000)}s.`.trim();
        resolve({ code, output });
      }
    );
  });
}

function firstLine(output: string): string {
  const line = output.split(/\r?\n/).map((part) => part.trim()).find(Boolean) ?? "";
  return line.length > 140 ? `${line.slice(0, 137)}…` : line;
}

async function checkTool(
  name: string,
  command: string,
  config: ToolchainConfig,
  optional = false
): Promise<ToolCheck> {
  const result = await runTool(command, ["--version"], config, undefined, 15000);
  if (result.code !== 0 || !result.output) {
    const missing = /ENOENT|not found|cannot find|no such file/i.test(result.output);
    return {
      name,
      binary: command,
      available: false,
      optional,
      detail: missing
        ? "Not found. Install TeX Live or MiKTeX, or set the TeX binary folder below."
        : firstLine(result.output) || "Could not run this tool.",
    };
  }
  return { name, binary: command, available: true, optional, detail: firstLine(result.output) };
}

/**
 * Run the version checks in parallel. Results are cached until the settings
 * change or the user asks for a fresh test.
 */
export async function testToolchain(config: ToolchainConfig, force = false): Promise<ToolCheck[]> {
  if (!isDesktop()) {
    return [
      {
        name: "Desktop TeX tools",
        binary: "",
        available: false,
        detail: "TikZ rendering and PDF export need desktop Obsidian with TeX installed.",
      },
    ];
  }

  const key = configKey(config);
  const cached = checkCache.get(key);
  if (cached && !force) return cached;

  const engine = resolveBinary(config.engine, config.texBinFolder);
  const latexmk = resolveBinary("latexmk", config.texBinFolder);
  const dvisvgm = config.dvisvgmPath || resolveBinary("dvisvgm", config.texBinFolder);

  const checks = await Promise.all([
    checkTool(`LaTeX engine (${config.engine})`, engine, config),
    checkTool("latexmk", latexmk, config, true),
    checkTool("dvisvgm", dvisvgm, config),
  ]);

  checkCache.set(key, checks);
  return checks;
}

function tail(text: string, length = 14000): string {
  if (!text) return "";
  return text.length > length ? `…\n${text.slice(-length)}` : text;
}

function errorHint(log: string): string {
  const line = log.split(/\r?\n/).find((part) => /^!|^.*:\d+:|error:/i.test(part.trim()));
  return line ? line.trim().slice(0, 220) : "";
}

/**
 * Compile a complete standalone LaTeX document and return the PDF bytes.
 * With a texPath, the existing file is compiled in place so relative images,
 * \\input files and .bib files resolve from the note's folder; auxiliary files
 * still go to a temporary output directory.
 */
export async function compilePdf(
  source: string,
  config: ToolchainConfig,
  options: CompileOptions = {}
): Promise<CompileResult> {
  const started = Date.now();
  const timeoutMs = options.timeoutMs ?? 180000;
  if (!isDesktop()) {
    return {
      ok: false,
      log: "",
      error: "PDF compilation needs desktop Obsidian with a local TeX installation.",
      elapsedMs: 0,
    };
  }

  let fs: any;
  let os: any;
  let path: any;
  try {
    fs = nodeRequire()("fs");
    os = nodeRequire()("os");
    path = nodeRequire()("path");
  } catch (error) {
    return { ok: false, log: String(error), error: "Node integration is unavailable.", elapsedMs: Date.now() - started };
  }

  const checks = await testToolchain(config);
  const engine = checks.find((check) => check.name.startsWith("LaTeX engine"));
  const latexmk = checks.find((check) => check.name === "latexmk");

  if (!engine?.available) {
    return {
      ok: false,
      log: engine?.detail ?? "",
      error: "The LaTeX engine was not found. Set the TeX binary folder in TeX Notes settings.",
      elapsedMs: Date.now() - started,
    };
  }

  const externalTex = options.texPath;
  const workingDirectory = externalTex
    ? options.workingDirectory ?? path.dirname(externalTex)
    : fs.mkdtempSync(path.join(os.tmpdir(), "tex-notes-"));
  const outputDirectory = externalTex
    ? fs.mkdtempSync(path.join(os.tmpdir(), "tex-notes-out-"))
    : workingDirectory;
  const texPath = externalTex ?? path.join(workingDirectory, "main.tex");
  const texName = path.basename(texPath);
  const compileTarget = externalTex ?? texName;
  const jobName = texName.replace(/\.tex$/i, "");
  const pdfPath = path.join(outputDirectory, `${jobName}.pdf`);
  const logPath = path.join(outputDirectory, `${jobName}.log`);
  let log = "";

  try {
    if (externalTex) {
      if (!fs.existsSync(texPath)) {
        return {
          ok: false,
          log: "",
          error: `The .tex file was not found: ${texPath}`,
          elapsedMs: Date.now() - started,
        };
      }
    } else {
      fs.writeFileSync(texPath, source, "utf8");
    }

    if (latexmk?.available) {
      const flag = config.engine === "pdflatex" ? "-pdf" : config.engine === "lualatex" ? "-lualatex" : "-xelatex";
      const result = await runTool(
        latexmk.binary,
        [
          flag,
          "-interaction=nonstopmode",
          "-halt-on-error",
          "-file-line-error",
          `-outdir=${outputDirectory}`,
          compileTarget,
        ],
        config,
        workingDirectory,
        timeoutMs
      );
      log += result.output;
    } else {
      // latexmk is optional: run the engine twice for references.
      for (let pass = 0; pass < 2; pass += 1) {
        const result = await runTool(
          engine.binary,
          [
            "-interaction=nonstopmode",
            "-halt-on-error",
            "-file-line-error",
            `-output-directory=${outputDirectory}`,
            compileTarget,
          ],
          config,
          workingDirectory,
          timeoutMs
        );
        log += result.output;
        if (result.code !== 0) break;
      }
    }

    if (fs.existsSync(pdfPath)) {
      const pdf = new Uint8Array(fs.readFileSync(pdfPath));
      const fullLog = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : log;
      return {
        ok: true,
        pdf,
        log: tail(fullLog),
        elapsedMs: Date.now() - started,
      };
    }

    const fullLog = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : log;
    const hint = errorHint(fullLog);
    return {
      ok: false,
      log: tail(fullLog || log),
      error: hint ? `LaTeX failed: ${hint}` : "LaTeX did not produce a PDF. See the compiler log for details.",
      elapsedMs: Date.now() - started,
    };
  } catch (error) {
    return {
      ok: false,
      log: tail(log || String(error)),
      error: `LaTeX could not be started: ${String(error)}`,
      elapsedMs: Date.now() - started,
    };
  } finally {
    try {
      fs.rmSync(outputDirectory, { recursive: true, force: true });
    } catch {
      // Temporary directory cleanup is best effort.
    }
  }
}

/** Compile to PDF, then convert the PDF to SVG with dvisvgm. */
export async function compileToSvg(
  source: string,
  config: ToolchainConfig,
  timeoutMs = 120000
): Promise<SvgResult> {
  if (!isDesktop()) {
    return { ok: false, log: "", error: "TikZ rendering needs desktop Obsidian with TeX installed." };
  }

  const checks = await testToolchain(config);
  const dvisvgm = checks.find((check) => check.name === "dvisvgm");
  if (!dvisvgm?.available) {
    return {
      ok: false,
      log: dvisvgm?.detail ?? "",
      error: "dvisvgm was not found. It ships with TeX Live; on MiKTeX install the dvisvgm package.",
    };
  }

  const compiled = await compilePdf(source, config, { timeoutMs });
  if (!compiled.ok || !compiled.pdf) {
    return { ok: false, log: compiled.log, error: compiled.error ?? "LaTeX failed." };
  }

  let fs: any;
  let os: any;
  let path: any;
  try {
    fs = nodeRequire()("fs");
    os = nodeRequire()("os");
    path = nodeRequire()("path");
  } catch (error) {
    return { ok: false, log: String(error), error: "Node integration is unavailable." };
  }

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tex-notes-svg-"));
  const pdfPath = path.join(directory, "diagram.pdf");
  const svgPath = path.join(directory, "diagram.svg");

  try {
    const BufferImpl = nodeRequire()("buffer").Buffer as typeof globalThis.Buffer;
    fs.writeFileSync(pdfPath, BufferImpl.from(compiled.pdf));
    const result = await runTool(
      dvisvgm.binary,
      ["--pdf", "--no-fonts", "--exact-bbox", `--output=${svgPath}`, pdfPath],
      config,
      directory,
      60000
    );

    if (fs.existsSync(svgPath)) {
      return { ok: true, svg: fs.readFileSync(svgPath, "utf8"), log: compiled.log };
    }

    return {
      ok: false,
      log: `${compiled.log}\n${result.output}`.trim(),
      error: firstLine(result.output) || "dvisvgm did not produce an SVG.",
    };
  } catch (error) {
    return { ok: false, log: compiled.log, error: `dvisvgm could not be started: ${String(error)}` };
  } finally {
    try {
      fs.rmSync(directory, { recursive: true, force: true });
    } catch {
      // Best effort.
    }
  }
}
