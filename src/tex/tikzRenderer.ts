import {
  FileSystemAdapter,
  MarkdownPostProcessorContext,
  MarkdownRenderChild,
  Platform,
} from "obsidian";
import type TeXNotesPlugin from "../main";
import { compileToSvg } from "./tools";

/* eslint-disable @typescript-eslint/no-explicit-any */
function nodeRequire(): any {
  const candidate = (window as any).require;
  if (typeof candidate !== "function") throw new Error("Node integration is unavailable.");
  return candidate;
}

export interface TikzRenderResult {
  svg?: string;
  error?: string;
  log?: string;
}

const COMMON_LIBRARIES =
  "\\usetikzlibrary{arrows.meta,positioning,calc,decorations.pathreplacing,decorations.markings,patterns,shapes.geometric,shapes.misc,angles,quotes,through,intersections,fit,backgrounds,mindmap,trees}";

function buildTikzDocument(source: string, preamble: string): string {
  if (/\\documentclass/.test(source)) return source;

  const lines = [
    "\\documentclass[tikz,border=2pt]{standalone}",
    "\\usepackage{amsmath,amssymb}",
    "\\usepackage{tikz}",
    COMMON_LIBRARIES,
  ];

  if (/\\begin\{axis\}/.test(source)) {
    lines.push("\\usepackage{pgfplots}", "\\pgfplotsset{compat=1.18}");
  }
  if (/\\begin\{circuitikz\}/.test(source)) lines.push("\\usepackage{circuitikz}");
  if (/\\begin\{tikzcd\}/.test(source)) lines.push("\\usepackage{tikz-cd}");
  if (/\\chemfig/.test(source)) lines.push("\\usepackage{chemfig}");
  if (preamble.trim()) lines.push(preamble.trim());

  const body = /\\begin\{(tikzpicture|axis|circuitikz|tikzcd)\}/.test(source)
    ? source
    : `\\begin{tikzpicture}\n${source}\n\\end{tikzpicture}`;

  lines.push("\\begin{document}", body, "\\end{document}");
  return lines.join("\n");
}

function buildLatexDocument(source: string, preamble: string): string {
  if (/\\documentclass/.test(source)) return source;
  return [
    "\\documentclass{article}",
    "\\usepackage{amsmath,amssymb}",
    "\\usepackage{tikz}",
    COMMON_LIBRARIES,
    preamble.trim(),
    "\\begin{document}",
    source,
    "\\end{document}",
  ]
    .filter(Boolean)
    .join("\n");
}

export function svgDataUrl(svg: string): string {
  try {
    const Buffer = nodeRequire()("buffer").Buffer as typeof globalThis.Buffer;
    return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
  } catch {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
}

export class TikzRenderer {
  private readonly plugin: TeXNotesPlugin;
  private readonly memory = new Map<string, TikzRenderResult>();
  private readonly inflight = new Map<string, Promise<TikzRenderResult>>();

  constructor(plugin: TeXNotesPlugin) {
    this.plugin = plugin;
  }

  private hash(input: string): string {
    try {
      return nodeRequire()("crypto").createHash("sha1").update(input).digest("hex");
    } catch {
      let hash = 0;
      for (let index = 0; index < input.length; index += 1) {
        hash = (hash << 5) - hash + input.charCodeAt(index);
        hash |= 0;
      }
      return `fallback-${Math.abs(hash).toString(16)}`;
    }
  }

  private cacheDirectory(): string | null {
    if (!Platform.isDesktopApp) return null;
    try {
      const fs = nodeRequire()("fs");
      const path = nodeRequire()("path");
      const adapter = this.plugin.app.vault.adapter;
      if (!(adapter instanceof FileSystemAdapter)) return null;
      const base = adapter.getBasePath();
      const relative = (this.plugin.manifest as { dir?: string }).dir ?? `${this.plugin.app.vault.configDir}/plugins/${this.plugin.manifest.id}`;
      const directory = path.join(base, relative, "cache");
      fs.mkdirSync(directory, { recursive: true });
      return directory;
    } catch {
      return null;
    }
  }

  private remember(key: string, result: TikzRenderResult): void {
    if (this.memory.size > 80) {
      const oldest = this.memory.keys().next().value;
      if (oldest) this.memory.delete(oldest);
    }
    this.memory.set(key, result);
  }

  async render(source: string, kind: "tikz" | "latex"): Promise<TikzRenderResult> {
    if (!Platform.isDesktopApp) {
      return { error: "TikZ rendering needs desktop Obsidian with a local TeX installation." };
    }
    if (!source.trim()) return { error: "This code block is empty." };

    const settings = this.plugin.settings;
    const key = this.hash(`${kind}\u0000${settings.engine}\u0000${settings.tikzPreamble}\u0000${source}`);

    const cached = this.memory.get(key);
    if (cached) return cached;

    const directory = this.cacheDirectory();
    if (directory) {
      try {
        const fs = nodeRequire()("fs");
        const path = nodeRequire()("path");
        const file = path.join(directory, `${key}.svg`);
        if (fs.existsSync(file)) {
          const result = { svg: fs.readFileSync(file, "utf8") };
          this.remember(key, result);
          return result;
        }
      } catch {
        // Cache is best effort.
      }
    }

    const existing = this.inflight.get(key);
    if (existing) return existing;

    const promise = this.compile(source, kind, key, directory).finally(() => {
      this.inflight.delete(key);
    });
    this.inflight.set(key, promise);
    return promise;
  }

  private async compile(
    source: string,
    kind: "tikz" | "latex",
    key: string,
    directory: string | null
  ): Promise<TikzRenderResult> {
    const settings = this.plugin.settings;
    const document = kind === "tikz" ? buildTikzDocument(source, settings.tikzPreamble) : buildLatexDocument(source, settings.tikzPreamble);

    const result = await compileToSvg(document, {
      engine: settings.engine,
      texBinFolder: settings.texBinFolder,
      dvisvgmPath: settings.dvisvgmPath,
    });

    if (!result.ok || !result.svg) {
      return { error: result.error ?? "TikZ compilation failed.", log: result.log };
    }

    const rendered: TikzRenderResult = { svg: result.svg, log: result.log };
    this.remember(key, rendered);

    if (directory) {
      try {
        const fs = nodeRequire()("fs");
        const path = nodeRequire()("path");
        fs.writeFileSync(path.join(directory, `${key}.svg`), result.svg, "utf8");
      } catch {
        // Caching is best effort.
      }
    }

    return rendered;
  }

  async clearCache(): Promise<void> {
    this.memory.clear();
    const directory = this.cacheDirectory();
    if (!directory) return;
    try {
      const fs = nodeRequire()("fs");
      const path = nodeRequire()("path");
      for (const name of fs.readdirSync(directory) as string[]) {
        if (name.endsWith(".svg")) {
          try {
            fs.unlinkSync(path.join(directory, name));
          } catch {
            // Ignore individual failures.
          }
        }
      }
    } catch {
      // Ignore cache cleanup failures.
    }
  }
}

export class TikzRenderChild extends MarkdownRenderChild {
  private readonly plugin: TeXNotesPlugin;
  private readonly source: string;
  private readonly kind: "tikz" | "latex";
  private cancelled = false;

  constructor(containerEl: HTMLElement, plugin: TeXNotesPlugin, source: string, kind: "tikz" | "latex") {
    super(containerEl);
    this.plugin = plugin;
    this.source = source;
    this.kind = kind;
  }

  onload(): void {
    this.containerEl.addClass("tex-notes-tikz");
    if (this.plugin.settings.invertTikzInDarkMode) this.containerEl.addClass("tex-notes-tikz--invert");

    if (!this.plugin.settings.renderTikz) {
      this.renderSourceOnly("TikZ rendering is turned off in TeX Notes settings.");
      return;
    }

    void this.render();
  }

  private async render(): Promise<void> {
    const container = this.containerEl;
    container.empty();
    const loading = container.createDiv({ cls: "tex-notes-tikz-loading" });
    loading.createDiv({ cls: "tex-notes-tikz-spinner" });
    loading.createSpan({ text: "Rendering TikZ…" });

    let result: Awaited<ReturnType<TikzRenderer["render"]>>;
    try {
      result = await this.plugin.renderer.render(this.source, this.kind);
    } catch (error) {
      if (this.cancelled) return;
      container.empty();
      const failure = container.createDiv({ cls: "tex-notes-tikz-error" });
      failure.createDiv({ cls: "tex-notes-tikz-error-title", text: "TikZ could not be rendered" });
      failure.createEl("p", { text: String(error) });
      return;
    }
    if (this.cancelled) return;

    container.empty();
    if (result.svg) {
      const image = container.createEl("img", { cls: "tex-notes-tikz-image" });
      image.src = svgDataUrl(result.svg);
      image.alt = "TikZ diagram";
      image.loading = "lazy";
      this.addSourceDetails();
      return;
    }

    const error = container.createDiv({ cls: "tex-notes-tikz-error" });
    error.createDiv({ cls: "tex-notes-tikz-error-title", text: "TikZ could not be rendered" });
    error.createEl("p", { text: result.error ?? "Unknown TeX error." });
    error.createEl("p", {
      cls: "tex-notes-tikz-hint",
      text: "Check Settings → TeX Notes → TeX installation. TeX and dvisvgm must be available on this computer.",
    });

    if (result.log) {
      const details = container.createEl("details", { cls: "tex-notes-tikz-log" });
      details.createEl("summary", { text: "Show compiler log" });
      details.createEl("pre").createEl("code", { text: result.log });
    }

    this.addSourceDetails();
  }

  private addSourceDetails(): void {
    const details = this.containerEl.createEl("details", { cls: "tex-notes-tikz-source" });
    details.createEl("summary", { text: this.kind === "tikz" ? "Show TikZ source" : "Show LaTeX source" });
    details.createEl("pre").createEl("code", { text: this.source });
  }

  private renderSourceOnly(message: string): void {
    const container = this.containerEl;
    container.empty();
    container.createDiv({ cls: "tex-notes-tikz-disabled", text: message });
    container.createEl("pre", { cls: "tex-notes-tikz-source-code" }).createEl("code", { text: this.source });
  }

  onunload(): void {
    this.cancelled = true;
  }
}

export function registerTikzProcessors(plugin: TeXNotesPlugin): void {
  const register = (kind: "tikz" | "latex") => {
    plugin.registerMarkdownCodeBlockProcessor(kind, (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
      ctx.addChild(new TikzRenderChild(el, plugin, source, kind));
    });
  };
  register("tikz");
  register("latex");
}

