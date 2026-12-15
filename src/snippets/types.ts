/**
 * Core snippet model.
 *
 * A snippet is deliberately small and readable: one trigger, one expansion.
 * The expansion can be a single LaTeX command (`\alpha`) or an entire
 * section, figure or document skeleton. This is what makes the same system
 * useful for both math symbols and full LaTeX blocks.
 */

export type SnippetMode = "any" | "math" | "text";
export type SnippetExpand = "auto" | "tab";

export interface Snippet {
  id: string;
  /** Text (or regular expression) that triggers the shortcut. */
  trigger: string;
  /** Text inserted by the shortcut. Supports $0, ${1:default}, ${VISUAL}, [[1]]. */
  replacement: string;
  description: string;
  /** Where the shortcut may fire. */
  mode: SnippetMode;
  /** "auto" expands on a delimiter, "tab" expands when Tab is pressed. */
  expand: SnippetExpand;
  /** Treat the trigger as a JavaScript regular expression. */
  regex: boolean;
  /** Flags for regular expression triggers (i, u and s are supported). */
  flags?: string;
  category: string;
  enabled: boolean;
  priority: number;
}

export interface NewSnippetInput {
  trigger: string;
  replacement: string;
  description?: string;
  mode?: SnippetMode;
  expand?: SnippetExpand;
  regex?: boolean;
  flags?: string;
  category?: string;
  enabled?: boolean;
  priority?: number;
}

let idCounter = 0;

export function makeSnippetId(): string {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  idCounter += 1;
  return `snip-${random}-${idCounter}`;
}

export function newSnippet(input: NewSnippetInput): Snippet {
  return {
    id: makeSnippetId(),
    trigger: input.trigger,
    replacement: input.replacement,
    description: input.description ?? "",
    mode: input.mode ?? "any",
    expand: input.expand ?? "tab",
    regex: input.regex ?? false,
    flags: input.flags,
    category: input.category ?? "My shortcuts",
    enabled: input.enabled ?? true,
    priority: input.priority ?? 0,
  };
}

export function ensureUniqueSnippetIds(snippets: Snippet[], existingIds: Iterable<string> = []): Snippet[] {
  const seen = new Set(existingIds);
  return snippets.map((snippet) => {
    if (!seen.has(snippet.id)) {
      seen.add(snippet.id);
      return snippet;
    }
    const id = makeSnippetId();
    seen.add(id);
    return { ...snippet, id };
  });
}

export function normalizeSnippet(raw: unknown, index = 0): Snippet | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.trigger !== "string" || !value.trigger) return null;
  if (typeof value.replacement !== "string") return null;

  const mode = value.mode === "math" || value.mode === "text" || value.mode === "any" ? value.mode : "any";
  const expand = value.expand === "auto" || value.expand === "tab" ? value.expand : "tab";

  return {
    id: typeof value.id === "string" && value.id ? value.id : `snip-imported-${index}-${Math.random().toString(36).slice(2, 8)}`,
    trigger: value.trigger,
    replacement: value.replacement,
    description: typeof value.description === "string" ? value.description : "",
    mode,
    expand,
    regex: value.regex === true,
    flags: typeof value.flags === "string" ? value.flags : undefined,
    category: typeof value.category === "string" && value.category ? value.category : "Imported",
    enabled: value.enabled !== false,
    priority: typeof value.priority === "number" && Number.isFinite(value.priority) ? value.priority : 0,
  };
}

const nl = (...lines: string[]): string => lines.join("\n");

function s(
  id: string,
  trigger: string,
  replacement: string,
  description: string,
  mode: SnippetMode,
  expand: SnippetExpand,
  category: string,
  priority = 0
): Snippet {
  return {
    id,
    trigger,
    replacement,
    description,
    mode,
    expand,
    regex: false,
    category,
    enabled: true,
    priority,
  };
}

const GREEK: Array<[string, string]> = [
  ["alpha", "alpha"],
  ["beta", "beta"],
  ["gamma", "gamma"],
  ["delta", "delta"],
  ["epsilon", "epsilon"],
  ["varepsilon", "varepsilon"],
  ["zeta", "zeta"],
  ["eta", "eta"],
  ["theta", "theta"],
  ["vartheta", "vartheta"],
  ["iota", "iota"],
  ["kappa", "kappa"],
  ["lambda", "lambda"],
  ["mu", "mu"],
  ["nu", "nu"],
  ["xi", "xi"],
  ["pi", "pi"],
  ["varpi", "varpi"],
  ["rho", "rho"],
  ["varrho", "varrho"],
  ["sigma", "sigma"],
  ["varsigma", "varsigma"],
  ["tau", "tau"],
  ["upsilon", "upsilon"],
  ["phi", "phi"],
  ["varphi", "varphi"],
  ["chi", "chi"],
  ["psi", "psi"],
  ["omega", "omega"],
  ["Gamma", "Gamma"],
  ["Delta", "Delta"],
  ["Theta", "Theta"],
  ["Lambda", "Lambda"],
  ["Xi", "Xi"],
  ["Pi", "Pi"],
  ["Sigma", "Sigma"],
  ["Upsilon", "Upsilon"],
  ["Phi", "Phi"],
  ["Psi", "Psi"],
  ["Omega", "Omega"],
];

/**
 * The starter library. It intentionally covers the whole range the plugin is
 * about: one-character symbols, command templates, whole math blocks and
 * complete LaTeX sections.
 */
export function createDefaultSnippets(): Snippet[] {
  const greek = GREEK.map(([trigger, command], index) =>
    s(`greek-${command}`, trigger, `\\${command}`, `Greek letter \\${command}`, "math", "auto", "Greek letters", 20 + index)
  );

  const symbols: Snippet[] = [
    s("sym-infty", "oo", "\\infty", "Infinity", "math", "auto", "Symbols"),
    s("sym-to", "->", "\\to", "Right arrow", "math", "auto", "Symbols"),
    s("sym-implies", "=>", "\\Rightarrow", "Implies arrow", "math", "auto", "Symbols"),
    s("sym-leq", "<=", "\\leq", "Less than or equal", "math", "auto", "Symbols"),
    s("sym-geq", ">=", "\\geq", "Greater than or equal", "math", "auto", "Symbols"),
    s("sym-neq", "!=", "\\neq", "Not equal", "math", "auto", "Symbols"),
    s("sym-approx", "~=", "\\approx", "Approximately equal", "math", "auto", "Symbols"),
    s("sym-pm", "+-", "\\pm", "Plus or minus", "math", "auto", "Symbols"),
    s("sym-mp", "-+", "\\mp", "Minus or plus", "math", "auto", "Symbols"),
    s("sym-dots", "...", "\\dots", "Ellipsis", "math", "auto", "Symbols"),
    s("sym-times", "xx", "\\times", "Multiplication", "math", "auto", "Symbols"),
    s("sym-cdot", "**", "\\cdot", "Dot product", "math", "auto", "Symbols"),
    s("sym-ll", "<<", "\\ll", "Much less than", "math", "auto", "Symbols"),
    s("sym-gg", ">>", "\\gg", "Much greater than", "math", "auto", "Symbols"),
    s("sym-nabla", "nabl", "\\nabla", "Nabla", "math", "auto", "Symbols"),
    s("sym-partial", "partial", "\\partial", "Partial derivative", "math", "tab", "Symbols"),
    s("sym-forall", "forall", "\\forall", "For all", "math", "auto", "Symbols"),
    s("sym-exists", "exists", "\\exists", "There exists", "math", "auto", "Symbols"),
    s("sym-in", "in", "\\in", "Element of", "math", "auto", "Symbols"),
    s("sym-notin", "notin", "\\notin", "Not an element of", "math", "auto", "Symbols"),
    s("sym-subset", "subset", "\\subset", "Subset", "math", "auto", "Symbols"),
    s("sym-subseteq", "subseteq", "\\subseteq", "Subset or equal", "math", "auto", "Symbols"),
    s("sym-supset", "supset", "\\supset", "Superset", "math", "auto", "Symbols"),
    s("sym-cup", "cup", "\\cup", "Union", "math", "auto", "Symbols"),
    s("sym-cap", "cap", "\\cap", "Intersection", "math", "auto", "Symbols"),
    s("sym-emptyset", "empt", "\\emptyset", "Empty set", "math", "auto", "Symbols"),
    s("sym-propto", "prop", "\\propto", "Proportional to", "math", "auto", "Symbols"),
    s("sym-perp", "perp", "\\perp", "Perpendicular", "math", "auto", "Symbols"),
    s("sym-angle", "ang", "\\angle", "Angle", "math", "auto", "Symbols"),
    s("sym-deg", "deg", "^{\\circ}", "Degrees", "math", "auto", "Symbols"),
    s("sym-R", "RR", "\\mathbb{R}", "Real numbers", "math", "auto", "Symbols"),
    s("sym-N", "NN", "\\mathbb{N}", "Natural numbers", "math", "auto", "Symbols"),
    s("sym-Z", "ZZ", "\\mathbb{Z}", "Integers", "math", "auto", "Symbols"),
    s("sym-Q", "QQ", "\\mathbb{Q}", "Rational numbers", "math", "auto", "Symbols"),
    s("sym-C", "CC", "\\mathbb{C}", "Complex numbers", "math", "auto", "Symbols"),
    s("sym-ell", "ell", "\\ell", "Script ell", "math", "auto", "Symbols"),
    s("sym-hbar", "hbar", "\\hbar", "Reduced Planck constant", "math", "auto", "Symbols"),
    s("sym-bra", "bra", "\\langle", "Left angle bracket", "math", "auto", "Symbols"),
    s("sym-ket", "ket", "\\rangle", "Right angle bracket", "math", "auto", "Symbols"),
  ];

  const structures: Snippet[] = [
    s("struct-frac", "frac", "\\frac{$0}{$1}", "Fraction", "math", "tab", "Math structures"),
    s("struct-dfrac", "dfrac", "\\dfrac{$0}{$1}", "Display fraction", "math", "tab", "Math structures"),
    s("struct-sqrt", "sqrt", "\\sqrt{$0}", "Square root", "math", "tab", "Math structures"),
    s("struct-root", "root", "\\sqrt[${0:n}]{$1}", "Nth root", "math", "tab", "Math structures"),
    s("struct-abs", "abs", "\\left|$0\\right|", "Absolute value", "math", "tab", "Math structures"),
    s("struct-norm", "norm", "\\left\\|$0\\right\\|", "Norm", "math", "tab", "Math structures"),
    s("struct-floor", "floor", "\\left\\lfloor $0 \\right\\rfloor", "Floor", "math", "tab", "Math structures"),
    s("struct-ceil", "ceil", "\\left\\lceil $0 \\right\\rceil", "Ceiling", "math", "tab", "Math structures"),
    s("struct-set", "set", "\\left\\{ $0 \\right\\}", "Set braces", "math", "tab", "Math structures"),
    s("struct-vec", "vec", "\\vec{$0}", "Vector", "math", "tab", "Math structures"),
    s("struct-bar", "bar", "\\bar{$0}", "Bar accent", "math", "tab", "Math structures"),
    s("struct-hat", "hat", "\\hat{$0}", "Hat accent", "math", "tab", "Math structures"),
    s("struct-tilde", "tilde", "\\tilde{$0}", "Tilde accent", "math", "tab", "Math structures"),
    s("struct-dot", "dot", "\\dot{$0}", "Dot accent", "math", "tab", "Math structures"),
    s("struct-overline", "overline", "\\overline{$0}", "Overline", "math", "tab", "Math structures"),
    s("struct-text", "text", "\\text{$0}", "Text inside math", "math", "tab", "Math structures"),
    s("struct-sum", "sum", "\\sum_{${0:i=1}}^{${1:N}} $2", "Sum", "math", "tab", "Math structures"),
    s("struct-prod", "prod", "\\prod_{${0:i=1}}^{${1:N}} $2", "Product", "math", "tab", "Math structures"),
    s("struct-int", "int", "\\int_{${0:a}}^{${1:b}} $2", "Integral", "math", "tab", "Math structures"),
    s("struct-iint", "iint", "\\iint_{${0:D}} $1", "Double integral", "math", "tab", "Math structures"),
    s("struct-lim", "lim", "\\lim_{${0:n \\to \\infty}} $1", "Limit", "math", "tab", "Math structures"),
    s("struct-binom", "binom", "\\binom{$0}{$1}", "Binomial coefficient", "math", "tab", "Math structures"),
    s("struct-dd", "dd", "\\frac{d${0}}{d${1}}", "Derivative", "math", "tab", "Math structures"),
    s("struct-pd", "pd", "\\frac{\\partial ${0}}{\\partial ${1}}", "Partial derivative fraction", "math", "tab", "Math structures"),
  ];

  const mathBlocks: Snippet[] = [
    s("block-eq", "eq", nl("$$", "$0", "$$"), "Display equation block", "text", "tab", "Math blocks"),
    s(
      "block-align",
      "align",
      nl("$$", "\\begin{aligned}", "$0", "\\end{aligned}", "$$"),
      "Aligned equations block",
      "text",
      "tab",
      "Math blocks"
    ),
    s("block-cases", "cases", nl("$$", "\\begin{cases}", "$0", "\\end{cases}", "$$"), "Cases block", "text", "tab", "Math blocks"),
    s("block-matrix", "mat", nl("$$", "\\begin{pmatrix}", "$0", "\\end{pmatrix}", "$$"), "Matrix block", "text", "tab", "Math blocks"),
  ];

  const documentSnippets: Snippet[] = [
    s("doc-section", "sec", nl("\\section{${0:Title}}", "", "$1"), "LaTeX section", "text", "tab", "Sections & structure"),
    s("doc-subsection", "sub", nl("\\subsection{${0:Title}}", "", "$1"), "LaTeX subsection", "text", "tab", "Sections & structure"),
    s(
      "doc-subsubsection",
      "subsub",
      nl("\\subsubsection{${0:Title}}", "", "$1"),
      "LaTeX subsubsection",
      "text",
      "tab",
      "Sections & structure"
    ),
    s("doc-paragraph", "par", nl("\\paragraph{${0:Title}}", "", "$1"), "LaTeX paragraph", "text", "tab", "Sections & structure"),
    s("doc-chapter", "chap", nl("\\chapter{${0:Title}}", "", "$1"), "LaTeX chapter (report/book)", "text", "tab", "Sections & structure"),
    s("doc-h1", "h1", "# ${0:Heading}", "Markdown heading 1", "text", "tab", "Sections & structure"),
    s("doc-h2", "h2", "## ${0:Heading}", "Markdown heading 2", "text", "tab", "Sections & structure"),
    s("doc-h3", "h3", "### ${0:Heading}", "Markdown heading 3", "text", "tab", "Sections & structure"),
    s("doc-item", "item", "- $0", "Bullet item", "text", "tab", "Sections & structure"),
    s("doc-enum", "enum", "1. $0", "Numbered item", "text", "tab", "Sections & structure"),
    s("doc-quote", "quote", "> $0", "Block quote", "text", "tab", "Sections & structure"),
  ];

  const tikzSnippets: Snippet[] = [
    s("tikz-block", "tikz", nl("```tikz", "$0", "```"), "TikZ picture rendered with local TeX", "text", "tab", "TikZ & figures"),
    s(
      "tikz-cd",
      "cd",
      nl("```tikz", "\\begin{tikzcd}", "$0", "\\end{tikzcd}", "```"),
      "Commutative diagram",
      "text",
      "tab",
      "TikZ & figures"
    ),
    s(
      "doc-figure",
      "figure",
      nl(
        "\\begin{figure}[htbp]",
        "  \\centering",
        "  \\includegraphics[width=0.8\\linewidth]{${0:image.png}}",
        "  \\caption{${1:Caption}}",
        "  \\label{fig:${2:label}}",
        "\\end{figure}",
        "$3"
      ),
      "Figure with caption and label",
      "text",
      "tab",
      "TikZ & figures"
    ),
    s(
      "doc-table",
      "table",
      nl(
        "\\begin{table}[htbp]",
        "  \\centering",
        "  \\begin{tabular}{${1:ll}}",
        "    \\hline",
        "    ${0:A} & B \\\\",
        "    \\hline",
        "  \\end{tabular}",
        "  \\caption{${2:Caption}}",
        "\\end{table}",
        "$3"
      ),
      "Table with caption",
      "text",
      "tab",
      "TikZ & figures"
    ),
  ];

  const textCommands: Snippet[] = [
    s("text-bf", "bf", "\\textbf{$0}", "Bold text", "any", "tab", "Text commands"),
    s("text-emph", "emph", "\\emph{$0}", "Emphasized text", "any", "tab", "Text commands"),
    s("text-it", "it", "\\textit{$0}", "Italic text", "any", "tab", "Text commands"),
    s("text-tt", "tt", "\\texttt{$0}", "Monospace text", "any", "tab", "Text commands"),
    s("text-ul", "ul", "\\underline{$0}", "Underlined text", "any", "tab", "Text commands"),
  ];

  const references: Snippet[] = [
    s("ref-cite", "cite", "\\cite{${0:key}}", "Citation", "any", "tab", "References"),
    s("ref-ref", "ref", "\\ref{${0:label}}", "Cross-reference", "any", "tab", "References"),
    s("ref-label", "label", "\\label{${0:label}}", "Label", "any", "tab", "References"),
    s("ref-href", "href", "\\href{${0:url}}{${1:text}}", "Hyperlink", "any", "tab", "References"),
    s("ref-url", "url", "\\url{${0:url}}", "URL", "any", "tab", "References"),
    s("ref-foot", "foot", "\\footnote{${0:text}}", "Footnote", "any", "tab", "References"),
    s("ref-today", "today", "\\today", "Today's date", "any", "tab", "References"),
  ];

  const environments: Snippet[] = [
    s(
      "env-theorem",
      "theorem",
      nl("\\begin{theorem}[${1:Name}]", "$0", "\\end{theorem}"),
      "Theorem environment",
      "text",
      "tab",
      "Environments"
    ),
    s("env-proof", "proofenv", nl("\\begin{proof}", "$0", "\\end{proof}"), "Proof environment", "text", "tab", "Environments"),
    s(
      "env-abstract",
      "abstract",
      nl("\\begin{abstract}", "$0", "\\end{abstract}"),
      "Abstract environment",
      "text",
      "tab",
      "Environments"
    ),
  ];

  return [
    ...greek,
    ...symbols,
    ...structures,
    ...mathBlocks,
    ...documentSnippets,
    ...tikzSnippets,
    ...textCommands,
    ...references,
    ...environments,
  ];
}

export const SNIPPET_SYNTAX_HELP = [
  "$0, $1 — cursor stops. The lowest number is visited first.",
  "${1:default} — a cursor stop with selected default text.",
  "${VISUAL} — the current editor selection (for wrapper shortcuts).",
  "[[0]], [[1]] — regex capture groups for regex triggers.",
  "Tab moves to the next stop; Shift-Tab goes back; Escape ends the shortcut.",
].join("\n");

export function categoryOrder(snippets: Snippet[]): string[] {
  const seen = new Set<string>();
  const order: string[] = [];
  for (const snippet of snippets) {
    if (!seen.has(snippet.category)) {
      seen.add(snippet.category);
      order.push(snippet.category);
    }
  }
  return order;
}

export function snippetModeLabel(mode: SnippetMode): string {
  if (mode === "math") return "math";
  if (mode === "text") return "text";
  return "any";
}

export function snippetExpandLabel(expand: SnippetExpand): string {
  return expand === "auto" ? "auto" : "Tab";
}
