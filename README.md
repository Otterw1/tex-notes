# TeX Notes for Obsidian

TeX Notes turns Obsidian into a comfortable place to write LaTeX-flavoured notes:

- **`.tex.md` notes** — a Markdown note whose name ends in `.tex`, so Obsidian indexes and renders it natively.
- **Shortcuts for everything** — from a single command (`\alpha`, `\frac`) to a whole LaTeX section, figure or TikZ picture.
- **Create shortcuts from selections** — select LaTeX in a note, run one command, give it a trigger.
- **Live LaTeX** — `\section{…}` renders as a heading, `equation`/`align` environments render as math, and `§…§` / `§§…§§` work in any Markdown note, in both reading view and live preview.
- **TikZ** — ` ```tikz ` blocks compile with your local TeX installation and render as SVG, in reading view and live preview.
- **PDF export** — convert a note to a standalone `.tex` document and compile it with `pdflatex`, `lualatex` or `xelatex`.
- **Local only** — nothing is uploaded. No TeX engine is bundled; TeX Notes uses the TeX distribution already on your computer.

Full usage documentation — a tutorial, how-to guides, reference pages and design notes — is in [`docs/`](docs/README.md).

## Why `.tex.md`?

Obsidian already has an excellent Markdown editor, math renderer, link system and file indexer. A `.tex.md` file keeps all of that: Obsidian sees the `.md` extension, so it opens, indexes and renders the note like any other Markdown file. The `.tex` part of the name makes the LaTeX intent explicit, makes links like `[[Notes.tex]]` natural, and gives export a predictable output name (`Notes.tex`, `Notes.pdf`).

There is no custom editor view to maintain and no lock-in: the file is still plain Markdown. Markdown headings, lists, links, code fences and `$math$` work normally; LaTeX section commands and math environments are rendered by this plugin. `§inline math§` and `§§display math§§` work in every Markdown note, including `.tex.md`.

## Installation

Requires Obsidian 1.6 or newer.

### From this folder

Follow [Install TeX Notes](docs/README.md#install) for the three-step plugin install. The built `main.js` is included; if you change the source, run `bun run build` again and copy the new file.

### Development

Requirements: [Bun](https://bun.sh/) (or Node.js 18+ and npm).

```bash
bun install
bun run dev        # bundle with inline source maps
bun run build      # production bundle -> main.js
bun run typecheck  # tsc --noEmit
bun test           # unit tests for matching, tabstops and Markdown → LaTeX
```

For live development, point a plugin folder at this directory (for example a symlink inside `<vault>/.obsidian/plugins/`).

## Quick start

1. Run **TeX Notes: New TeX note (.tex.md)** from the command palette or click the new-note ribbon icon.
2. Type `sec` and press **Tab**. The shortcut expands to a complete section:

   ```latex
   \section{Title}
   ```

   The title is selected; type over it. Press **Tab** again to move to the next cursor stop.
3. Open the shortcut palette with **TeX Notes: Insert LaTeX shortcut** (or the sigma ribbon icon) and browse the starter library.
4. To keep a piece of LaTeX you already wrote, select it and run **TeX Notes: Create LaTeX shortcut from selection** (also in the editor context menu). Give it a trigger such as `thm` or `fig`; it is reusable immediately.

## Shortcuts

A shortcut has a **trigger**, an **expansion**, a **mode**, and an **expansion style**.

| Field | Meaning |
| --- | --- |
| Trigger | What you type. Keep it short: `sec`, `frac`, `eq`, `tikz`. |
| Expansion | The text that replaces the trigger. It can be one command, a math block, or an entire LaTeX section. |
| Mode | `math` fires only inside `$…$`, `$$…$$`, `§…§`, `§§…§§` or math environments; `text` fires outside math; `any` works everywhere. Shortcuts never fire inside code blocks. |
| Expansion style | `Tab` waits for the Tab key. `auto` expands after you type a delimiter, so `alpha ` becomes `\alpha ` without touching Tab. |

### Cursor stops

Expansions can describe where the caret should go:

| Syntax | Meaning |
| --- | --- |
| `$0`, `$1`, `$2` | Cursor stops. The lowest number is visited first. |
| `${1:default}` | A stop with selected default text. |
| `${VISUAL}` | The text selected when the shortcut is inserted. |
| `\$` | A literal LaTeX `\$`, not a cursor stop. |
| `[[1]]`, `[[2]]` | Regex capture groups, for advanced regex triggers. |

Tab moves to the next stop, **Shift-Tab** goes back, and **Escape** ends the shortcut. The status bar shows a `Tab → …` hint while a Tab shortcut matches the text before the cursor.

### Starter library

The built-in library is grouped into **Greek letters**, **Symbols**, **Math structures**, **Math blocks**, **Sections & structure**, **TikZ & figures**, **Text commands**, **References** and **Environments**. A few examples:

| Type | Trigger | Result |
| --- | --- | --- |
| Symbol | `alpha` + space | `\alpha` |
| Symbol | `->` | `\to` |
| Structure | `frac` + Tab | `\frac{}{}` with two stops |
| Block | `eq` + Tab | a `$$ … $$` display block |
| Section | `sec` + Tab | a complete `\section{…}` |
| Figure | `figure` + Tab | `figure` + `\includegraphics` + caption + label |
| TikZ | `tikz` + Tab | a fenced `tikz` block |
| Text | `bf` + Tab | `\textbf{…}` |

### Creating a shortcut from a selection

This is the fastest way to turn a one-off command into a reusable tool:

1. Select `\begin{theorem}[…] … \end{theorem}` (or `\alpha`, or an entire section) in a note.
2. Run **Create LaTeX shortcut from selection**.
3. Choose a trigger. The editor guesses a sensible mode (`text` for sections and complete math blocks, `math` for bare math content). If the suggested trigger is already used, it adds a number (`sec2`).
4. Press **Create shortcut**. The original selection stays where it is; the shortcut is now in the library.

The shortcut editor also has a live preview, regex support, priority, category and import/export. Regex triggers use `[[1]]` for capture groups:

```json
{
  "trigger": "([A-Za-z]+)ppp",
  "replacement": "[[1]]_{1} + \\cdots + [[1]]_{${0:n}}",
  "mode": "math",
  "expand": "tab",
  "regex": true
}
```

## LaTeX in any Markdown note

You do not need a `.tex.md` file to use LaTeX. In any Markdown note:

- `§x^2 + y^2§` renders inline math.
- `§§` … `§§` renders display math and can span multiple lines.

Inline `§…§` stays on one line; `§§…§§` is the multiline form. Shortcuts work inside them exactly as they do inside `$…$`, and **Export note to .tex** turns them into ordinary `$…$` / `$$…$$` math. Use a backslash (`\§`) for a literal section sign in text; inside a formula, LaTeX's `\S` prints the same sign.

Reading view renders a `§§` block when it is one Markdown paragraph (line breaks inside it are fine). Live preview and export also keep blank lines inside a block, but a blank line starts a new Markdown paragraph in reading view.

Reading view reads inline `§…§` from the note source, as live preview and export do, so LaTeX escapes such as `\{` or `\,` survive. A top-level `§§` block that is its own paragraph is read from source too, so `\\` row breaks survive.

See `examples/section-math.md` for a note that checks inline, multiline, escaped and exported § math.

## `.tex.md` notes

A `.tex.md` note can mix Markdown and LaTeX:

```markdown
---
title: Waves
author: Ada
date: 2026-12-04
---

\section{Introduction}

The wave equation is $u_{tt} = c^2 u_{xx}$.

\subsection{Derivation}

\begin{equation}
  u(x,t) = f(x - ct) + g(x + ct)
\end{equation}
```

In reading view and live preview:

- `\section`, `\subsection`, `\subsubsection`, `\paragraph` and `\chapter` become headings. Put the cursor on the line in live preview to edit the raw command.
- `equation`, `align`, `alignat`, `flalign`, `gather`, `multline`, `eqnarray`, `displaymath`, `split`, `cases` and `math` environments render as display math. In live preview the rendered formula appears below the source, so the source stays editable.
- `theorem`, `lemma`, `corollary`, `definition`, `example`, `proof` and `abstract` render as labelled blocks. Add an optional title with `[Title]`; numbered environments share one note-wide counter, and `proof` ends with a QED mark. A block may span several paragraphs, and display math environments inside its body are rendered too. See `examples/theorem-environments.tex.md` for a note that checks all four requested environments in reading view, live preview and export.
- `\textbf`, `\textit`, `\emph`, `\underline` and `\texttt` render inline in reading view.
- Everything else stays normal Markdown. `$inline math$` and `$$display math$$` are rendered by Obsidian as usual.

## TikZ

Put TikZ in a fenced block:

````markdown
```tikz
\begin{tikzpicture}
  \draw[->] (0,0) -- (2,1);
  \node at (1,1.4) {$f$};
\end{tikzpicture}
```
````

The block is compiled with your local TeX installation and converted to SVG with `dvisvgm`. It renders in reading view and as a preview below the block in live preview once the cursor is outside it. Results are cached in the plugin folder; **Clear TikZ render cache** forces a rebuild.

The preamble includes TikZ and common libraries, plus `pgfplots`, `circuitikz`, `tikz-cd` and `chemfig` when their environments/commands appear. Add your own packages or libraries with **Settings → TeX Notes → TikZ preamble**.

## PDF export

**Export note to .tex** converts Markdown structure to LaTeX:

- `§…§` / `§§…§§` → `$…$` / `$$…$$` math

- headings → `\section`/`\subsection`/…
- lists → `itemize`/`enumerate`
- pipe tables → `tabular`
- fenced code → `verbatim` (and `tikz`/`latex` fences → raw LaTeX)
- blockquotes → `quote`
- bold/italic/inline code/links → `\textbf`, `\emph`, `\texttt`, `\href`
- existing math and raw LaTeX blocks are preserved exactly

**Compile note to PDF** writes the `.tex` beside the note (or in the configured output folder), then compiles it with the note folder as the working directory so relative images, `\input` files and `.bib` files resolve. Build files go to a temporary directory; the PDF is copied into the vault and optionally opened. Compiler output is shown in a log modal on failure.

If an output `.tex` or `.pdf` file already exists, TeX Notes asks for confirmation before it replaces the file. A `.tex` note compiled in place is the source, not an output file, so it is not counted.

### Requirements

- Desktop Obsidian.
- A TeX distribution: TeX Live, MacTeX or MiKTeX.
- `pdflatex` (or `lualatex`/`xelatex`).
- `dvisvgm` for TikZ. It ships with TeX Live; MiKTeX users may need to install it.
- `latexmk` is strongly recommended. Without it, TeX Notes calls the engine twice.

If the tools are not on `PATH`, set **TeX binary folder** and/or **dvisvgm path** in settings and use **Test installation**.

## Commands

| Command | What it does |
| --- | --- |
| New TeX note (.tex.md) | Create a note from the template. |
| Insert LaTeX shortcut | Searchable palette of enabled shortcuts. |
| Go to section | Jump to a section command in the current `.tex.md` note. |
| Create LaTeX shortcut from selection | Turn the current selection into a shortcut. |
| Export note to .tex | Convert the current note to a standalone LaTeX document. |
| Compile note to PDF | Export and compile with local TeX. |
| Clear TikZ render cache | Rebuild diagrams on next render. |
| Show TeX Notes help | Syntax, commands and requirements inside Obsidian. |

## How it was designed

TeX Notes is a new implementation. It borrows the good ideas of existing plugins rather than wrapping one:

- **[obsidian-latex-suite](https://github.com/artisticat1/obsidian-latex-suite)** — the trigger/replacement/tabstop model, `$0`/`${1:…}` stops, math/text/code modes, Tab expansion, and status hints. TeX Notes implements a smaller, purpose-built version with a visual editor and "create from selection".
- **[obsidian-tikzjax](https://github.com/artisticat1/obsidian-tikzjax)** and **[Native TikZ](https://community.obsidian.md/plugins/tikz)** — the rendering approach. TikZJax compiles TeX to WASM in the browser; Native TikZ uses local TeX and `dvisvgm`. TeX Notes uses the local-TeX approach so any installed package works, at the cost of requiring TeX on desktop.
- **[latex-vault](https://github.com/godjeam/latex-vault)** — caching, `pdflatex` + `dvisvgm` fallback and block rendering in both reading and edit modes.
- **[obsidian-latex](https://github.com/artisticat1/obsidian-latex)** — Markdown-to-LaTeX export and PDF compilation with `latexmk`.

The `.tex.md` format is intentionally just Markdown. No custom editor view means Obsidian's own editing, linking, search and graph features keep working, including on mobile.

## Compatibility and limitations

- Shortcuts work on desktop and mobile.
- TikZ rendering and PDF compilation need desktop Obsidian and a local TeX installation. On mobile they show a clear message instead of failing silently.
- TeX Notes is not a full LaTeX IDE: it does not implement a WYSIWYG LaTeX source editor, SyncTeX, or a bibliography manager. `latexmk` handles BibTeX when it is available.
- The Markdown → LaTeX converter is conservative. Complex custom Markdown extensions (callout nesting, Dataview expressions, embedded HTML) are not translated; raw LaTeX is passed through untouched.
- Other snippet plugins may also bind Tab. If two plugins expand at the same time, disable shortcut expansion in one of them.

## Privacy

Everything runs locally. TeX Notes makes no network requests and sends no note content anywhere. The only external processes it starts are your TeX tools (`latexmk`/`pdflatex`/`lualatex`/`xelatex` and `dvisvgm`).

## License

MIT. See [LICENSE](LICENSE).
