# TeX Notes documentation

TeX Notes is an Obsidian plugin for writing LaTeX-flavoured Markdown notes: `.tex.md` files that Obsidian indexes, links and renders like any other note, with shortcuts, section-sign math, theorem blocks, TikZ diagrams and PDF export.

This documentation is for people who use the plugin in a vault. Development commands and the project's design context stay in the [project README](../README.md); installation is below.

## How these docs are organised

The set follows the four [Diátaxis](https://diataxis.fr/) modes. Each document does one job, so you can go straight to the kind of help you need.

| I want to… | Mode | Document |
| --- | --- | --- |
| Learn the plugin from scratch, in order | Tutorial | [Your first TeX note](tutorials/getting-started.md) |
| Solve a specific task | How-to guide | [Create and manage shortcuts](how-to/create-and-manage-shortcuts.md) |
| | | [Write theorem-like blocks](how-to/write-theorem-blocks.md) |
| | | [Render TikZ diagrams](how-to/render-tikz.md) |
| | | [Export LaTeX and compile PDFs](how-to/export-and-compile.md) |
| Look up exact behaviour | Reference | [Commands](reference/commands.md) |
| | | [Settings](reference/settings.md) |
| | | [Syntax](reference/syntax.md) |
| | | [Shortcuts](reference/shortcuts.md) |
| | | [Markdown to LaTeX export](reference/export.md) |
| Understand why it works this way | Explanation | [Design and rendering model](explanation/design.md) |

## Start here

- **New to TeX Notes:** work through [Your first TeX note](tutorials/getting-started.md). It takes about fifteen minutes and ends with a compiled PDF.
- **Already writing notes:** read [Syntax](reference/syntax.md) for what renders in reading view, live preview and export.
- **Stuck on a step:** the how-to guides end with a troubleshooting table, and [Settings](reference/settings.md) lists every switch that changes behaviour.

## Install

1. Create `<vault>/.obsidian/plugins/tex-notes/`.
2. Copy `main.js`, `manifest.json` and `styles.css` into it.
3. Open **Settings → Community plugins**, reload the list if necessary, and enable **TeX Notes**.

Obsidian 1.6 or newer is required. To build from source, see the [project README](../README.md#development).

## Conventions used here

- Command names are written as they appear in the command palette, for example **TeX Notes: Export note to .tex**. The `TeX Notes:` prefix is added by Obsidian.
- A **shortcut** is one saved trigger and expansion. The data format and the settings file call the same objects `snippets`.
- A **`.tex.md` note** is an ordinary Markdown file whose path ends in `.tex.md`.
- `§…§` and `§§…§§` are the section-sign math delimiters. They work in every Markdown note, not only `.tex.md` files.
- **Desktop** means the Obsidian desktop app. TikZ and PDF features need it, plus a local TeX installation; shortcuts and math rendering work on mobile too.
- Code blocks marked `markdown` show note source, and blocks marked `latex` show exported or raw LaTeX.

## Requirements at a glance

| Feature | Needs |
| --- | --- |
| Shortcuts, section-sign math, theorem blocks | Obsidian 1.6 or newer, desktop or mobile |
| TikZ rendering | Desktop Obsidian, a TeX distribution, `dvisvgm` |
| PDF compilation | Desktop Obsidian, `pdflatex`, `lualatex` or `xelatex`; `latexmk` recommended |

The plugin runs entirely on your computer. It makes no network requests and starts only your own TeX tools. See [Design and rendering model](explanation/design.md#local-tex-and-its-trade-offs) for what that choice buys and costs.

## Example notes

The repository ships two notes for checking behaviour in a real vault:

- [`examples/theorem-environments.tex.md`](../examples/theorem-environments.tex.md) exercises theorem, proof, definition and abstract blocks, numbering across them, a multi-paragraph proof and display math inside a theorem.
- [`examples/section-math.md`](../examples/section-math.md) exercises inline, multiline, escaped, Markdown-split and link-URL section-sign math, and export.
