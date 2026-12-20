# Commands

TeX Notes adds eight commands to Obsidian's command palette, two ribbon buttons, two editor context-menu items and, on desktop, a status-bar hint. None of them have a default hotkey; assign one in **Settings → Hotkeys** if you use a command often.

## Command palette

| Command | What it does | Requirements |
| --- | --- | --- |
| **New TeX note (.tex.md)** | Creates `Untitled.tex.md` from the new-note template, opens it, and adds a number if that name is taken. | A vault folder that can be written |
| **Insert LaTeX shortcut** | Opens a fuzzy-searchable palette of enabled shortcuts and inserts the chosen one at the cursor. | At least one enabled shortcut; a Markdown note open |
| **Go to section** | Lists the section commands in the active `.tex.md` note and moves the cursor to the chosen heading line. | An active `.tex.md` note with at least one section command |
| **Create LaTeX shortcut from selection** | Opens the shortcut editor with the current editor selection as the expansion. | A Markdown editor active; the selection may be empty |
| **Export note to .tex** | Converts the active note to a standalone LaTeX document and writes `<name>.tex`. | An active Markdown or `.tex` note |
| **Compile note to PDF** | Writes the `.tex` file and compiles it with the local TeX installation, then saves `<name>.pdf`. | Desktop Obsidian and a working TeX installation |
| **Clear TikZ render cache** | Deletes cached TikZ SVGs and forces diagrams to recompile on their next render. | Desktop Obsidian |
| **Show TeX Notes help** | Opens the in-app help modal with syntax, commands and requirements. | — |

With the palette command, an empty selection opens the editor with a blank expansion. The editor context-menu item is shown only for a non-blank selection.

The command IDs are `new-tex-note`, `insert-shortcut`, `go-to-section`, `create-shortcut-from-selection`, `export-tex`, `compile-pdf`, `clear-tikz-cache` and `show-help`, if you are configuring a hotkey file or an automation by hand.

## Ribbon and editor menu

| Surface | Item | Action |
| --- | --- | --- |
| Ribbon | New-note icon (`file-plus-2`) | Same as **New TeX note (.tex.md)** |
| Ribbon | Sigma icon (`sigma`) | Same as **Insert LaTeX shortcut** |
| Editor context menu | **Create LaTeX shortcut from selection** | Shown only when the selection is not blank |
| Editor context menu | **Insert LaTeX shortcut** | Always shown in a Markdown editor |

## Status bar

On desktop, the status bar shows `Tab → <trigger> · <description>` while the text before the cursor matches a Tab shortcut and **Show Tab shortcuts in the status bar** is enabled. The hint is hidden while the selection is not empty, while the editor is not focused, during IME composition, and whenever no Tab shortcut matches. Clicking the hint opens the shortcut palette.

The status bar is not created on mobile, so the hint is desktop-only even though shortcut expansion itself works on mobile.

## Settings actions

These are not palette commands, but they run the same operations:

| Location | Action |
| --- | --- |
| **Settings → TeX Notes → Add shortcut** | Opens the shortcut editor |
| **Settings → TeX Notes → Import** / **Export** | Moves the shortcut library as JSON |
| **Settings → TeX Notes → Restore defaults** | Replaces the library with the 137 built-ins after confirmation |
| **Settings → TeX Notes → Test installation** | Runs version checks for the engine, `latexmk` and `dvisvgm` |
| **Settings → TeX Notes → Clear render cache** | Same as **Clear TikZ render cache** |
| **Settings → TeX Notes → Export .tex** / **Compile PDF** | Same as the palette commands, for the current note |
| **Settings → TeX Notes → Open help** | Same as **Show TeX Notes help** |

## Notes on command behaviour

- **New TeX note** creates the file in **New note folder** when it is set, otherwise in the folder of the active note, or at the vault root. The default template fills `{{title}}` with `Untitled`, `{{date}}` with `YYYY-MM-DD` and `{{time}}` with `HH:MM`.
- **Insert LaTeX shortcut** inserts at the cursor. If the cursor is empty and immediately follows a literal trigger, that trigger text is replaced, so the palette behaves like typing the shortcut and accepting it. With text selected, the selection is replaced and `${VISUAL}` in the expansion receives the selected text.
- **Go to section** includes `\part`, `\chapter`, `\section`, `\subsection`, `\subsubsection`, `\paragraph` and `\subparagraph`. The picker lists headings in source order until you type a search; fuzzy matching then sorts them. It skips lines in frontmatter, fenced code, math, theorem-like blocks, blockquotes and indented code, and live preview uses the same list of headings. In reading view, choosing a heading switches the note to editing and puts the cursor on the heading line. It does not add headings to Obsidian's Outline or make `[[Note#Section]]` links resolve.
- **Export** and **Compile** read the editor buffer when a Markdown view is active, so unsaved changes are included. When no Markdown view is active, they read the active file from disk.
- **Export** and **Compile** ask for confirmation before they replace an existing `.tex` or `.pdf` file. **Compile** asks once for all existing output files. If you cancel, it does not write the `.tex` file or start the compiler. A `.tex` note compiled in place is the source, not an output file, so only an existing `.pdf` or a `.tex` in a different output folder asks for confirmation.
- **Compile** writes the `.tex` file even when LaTeX fails. Use it to inspect what the converter produced.
- On mobile, **Compile note to PDF** and TikZ rendering report that they need desktop Obsidian; they do not fail silently.

For what each setting does, see [Settings](settings.md). For the conversion rules behind the two export commands, see [Markdown to LaTeX export](export.md).
