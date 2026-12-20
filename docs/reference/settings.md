# Settings

TeX Notes adds a **TeX Notes** tab to Obsidian settings. Every control saves immediately; there is no Apply button. The settings are stored in the plugin's `data.json` inside the vault's configuration folder, usually `.obsidian/plugins/tex-notes/data.json`.

The tab is organised into five sections plus an About block. This page lists every setting, its default and its effect.

## Shortcuts

The shortcut list at the top of the tab is the library editor, not a single setting. It shows the enabled count, a filter box, and a row per shortcut with its trigger, description, mode, expansion style and controls.

| Control | Effect |
| --- | --- |
| Search field | Filters by trigger, description or category. |
| **Add shortcut** | Opens the shortcut editor for a new entry. |
| **Import** | Appends or replaces the library from JSON. |
| **Export** | Shows the whole library as JSON with **Copy JSON**. |
| Row toggle | Enables or disables one shortcut without deleting it. |
| Pencil | Edits the shortcut, including its regex and priority. |
| Trash | Deletes the shortcut after confirmation. |
| **Restore defaults** | Replaces the entire library with the 137 built-in shortcuts, after a confirmation that states how many shortcuts will be replaced. |

`settings.snippets` is the stored array. It is the only setting edited through the list rather than a labelled field.

## Expansion

| Setting | Default | Effect |
| --- | --- | --- |
| **Enable shortcut expansion** | On | Global switch for trigger expansion. Turning it off keeps the library intact. |
| **Only expand inside .tex.md notes** | Off | When on, shortcuts fire only in files whose path ends in `.tex.md`. When off, they also fire in ordinary Markdown notes. |
| **Show Tab shortcuts in the status bar** | On | Shows the `Tab → …` hint on desktop while a Tab shortcut matches. Has no effect on mobile, where no status bar item exists. |

## .tex.md notes

| Setting | Default | Effect |
| --- | --- | --- |
| **New note template** | Frontmatter plus `\section{{{title}}}` | Template for **New TeX note**. Variables: `{{title}}`, `{{date}}` (`YYYY-MM-DD`), `{{time}}` (`HH:MM`). |
| **New note folder** | Empty | Vault-relative folder for new notes. Empty means the active note's folder, or the vault root when no note is active. Missing folders are created. |
| **Open .tex files in the Markdown editor** | Off | Registers the plain `.tex` extension with Obsidian's Markdown view. Requires a restart. If another plugin already owns `.tex`, a notice reports the conflict. |

The default template is:

```markdown
---
title: {{title}}
author:
date: {{date}}
---

\section{{{title}}}
```

The double braces around `{{title}}` in the section command are not a typo: the outer braces belong to `\section{…}`, the inner `{{title}}` is the variable.

## Rendering

| Setting | Default | Effect |
| --- | --- | --- |
| **Live preview for LaTeX blocks** | On | Renders section commands, math environments and theorem-like blocks in `.tex.md` notes, and `§…§` / `§§…§§` math in every note, while editing. Changing it rebuilds open editors. |
| **Render TikZ blocks** | On | Compiles ```` ```tikz ```` fences with the local TeX installation. Requires `dvisvgm`. Changing it rebuilds open editors. |
| **Invert diagrams in dark mode** | On | Applies a CSS inversion so black TikZ lines remain visible on dark themes. |
| **TikZ preamble** | Empty | Extra packages, libraries or `\tikzset` lines inserted into every TikZ document. It affects TikZ rendering and `latex` fences, not PDF export. |
| **Test installation** | — | Runs the engine, `latexmk` (optional) and `dvisvgm` version checks in parallel and shows pass, warning or fail per tool. |
| **Clear render cache** | — | Deletes the cached TikZ SVGs in the plugin's `cache/` folder. |

Test results are cached until the engine, TeX binary folder or `dvisvgm` path changes, or until **Test installation** is clicked again.

Reading-view rendering does not have its own switch. It is always on; **Live preview for LaTeX blocks** controls the editing surface only.

## Export and PDF

| Setting | Default | Effect |
| --- | --- | --- |
| **Document class** | `article` | One of `article`, `report`, `book`, `standalone`. Used in `\documentclass`. |
| **Font size** | `11pt` | One of `10pt`, `11pt`, `12pt`. Class option. |
| **Page margin** | `2.5cm` | Value passed to `geometry`. Ignored for `standalone`, which has no page margin. |
| **LaTeX engine** | `pdflatex` | One of `pdflatex`, `lualatex`, `xelatex`. Used for PDF compilation and TikZ. Changing it rebuilds open editors. |
| **TeX binary folder** | Empty | Folder containing the engine and `latexmk` when they are not on `PATH`. It is also prepended to `PATH` for the compiler process. |
| **dvisvgm path** | Empty | Full path to `dvisvgm` when it is not on `PATH`. |
| **Extra preamble** | Empty | Text inserted into every exported document before `\begin{document}`, for packages and macros. It is not added to TikZ renders; use **TikZ preamble** for those. |
| **Output folder** | Empty | Vault-relative folder for `.tex` and `.pdf`. Empty writes beside the note. Missing folders are created. |
| **Open PDF after compiling** | On | Opens the generated PDF in Obsidian when it is inside the vault. |
| **Export .tex** | — | Exports the current note, same as the command, including the overwrite confirmation. |
| **Compile PDF** | — | Compiles the current note, same as the command, including the overwrite confirmation. |

`pdflatex` export adds `fontenc` and `inputenc` automatically; `lualatex` and `xelatex` do not. The `geometry` package is skipped for `standalone`.

## About

**Open help** launches the in-app help modal. The About text repeats the privacy statement: everything runs locally, notes are never uploaded, and TikZ/PDF features need desktop Obsidian with TeX.

## Validation on load

The plugin repairs stored values that no longer match the current options:

- An unknown **LaTeX engine** falls back to `pdflatex`.
- An unknown **Document class** falls back to `article`.
- An unknown **Font size** falls back to `11pt`.
- If `snippets` is missing or not an array, the starter library is restored.
- Entries without a non-empty string `trigger` or a string `replacement` are dropped.
- Unknown `mode` and `expand` values become `any` and `tab`.
- Duplicate snippet IDs are reassigned.

Other saved values, such as paths and the template, are kept as written.

## Where the settings live

Obsidian stores plugin settings through `saveData`, which writes `data.json` in the plugin folder. Copying that file backs up both settings and shortcuts, but **Export** is the safer way to move a library between vaults: it produces a portable JSON array without vault-specific paths.
