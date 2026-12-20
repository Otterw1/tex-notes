# Design and rendering model

TeX Notes is a small plugin with an unusually wide surface: the same note has to behave sensibly in reading view, while being edited, and when exported to LaTeX. This page explains the model behind those three surfaces and the trade-offs that shaped it.

It is understanding-oriented. For exact syntax, see [Syntax](../reference/syntax.md); for settings, see [Settings](../reference/settings.md).

## Why .tex.md

Obsidian already has a strong Markdown editor, file indexer, link system, search, graph and math renderer. Replacing any of those with a custom LaTeX editor would mean maintaining a second editor and losing Obsidian's features inside it.

A `.tex.md` note is therefore still a Markdown file:

- Obsidian sees the `.md` extension, so the note is indexed, linked, searched and rendered normally.
- `$math$`, Markdown headings, lists, links, code fences and embeds keep working.
- The file remains portable plain text. There is no lock-in and no custom view state.
- The `.tex` part of the name marks the intent, makes `[[Notes.tex]]` natural and gives export a predictable output name (`Notes.tex`, `Notes.pdf`).
- The same file opens on mobile, where shortcuts and math rendering still work even though TeX compilation does not.

The cost is that the plugin cannot change how Obsidian parses the file. It works as a set of renderers and converters around standard Markdown, not as a new editor.

## One source, three surfaces

The Markdown source is canonical. Every rendered view is derived from it, and none of them writes back.

| Surface | Input | What it does | Main code |
| --- | --- | --- | --- |
| Reading view | Rendered HTML sections plus the note source | Replaces section-command paragraphs, math-environment paragraphs and theorem blocks; renders section-sign math and inline commands | `src/render/postProcessor.ts` |
| Live preview | Editor state | Builds CodeMirror decorations and widgets; replaces or supplements source only while the cursor is outside | `src/render/livePreview.ts` |
| Export | Note source | Converts Markdown structure to a standalone LaTeX document | `src/tex/convert.ts`, `src/tex/exportService.ts` |

The surfaces share the parsing and rendering primitives:

- `src/render/environments.ts` owns the environment registry, the regexes and the theorem section planner.
- `src/render/latexBlocks.ts` owns section-command parsing and heading levels.
- `src/render/theorem.ts` builds theorem DOM for both preview surfaces.
- `src/render/latexText.ts` renders mixed text and § math for both preview surfaces.
- `src/sectionMath.ts` owns the section-sign delimiter scanner used everywhere, including export.

This sharing is deliberate: a change to an environment or a section command should not make reading view, live preview and export disagree.

## The environment registry

`src/render/environments.ts` is the single list of math environments and theorem-like environments. The snippet scanner and both preview surfaces derive their environment names from it instead of hard-coding them; the exporter uses the theorem list to normalise titles.

A consequence is that adding a theorem-like environment in one place makes the preview surfaces recognise it. Export still needs a matching `\newtheorem` definition in the generated preamble, because LaTeX must know the environment too. The two lists are intentionally separate: preview support and LaTeX definitions are different concerns.

## Editing and numbering

Live preview follows a "source on demand" rule: a rendered block yields to the raw source as soon as the cursor touches it. That keeps the file editable in place and avoids a second, hidden editor state. Reading view has no cursor, so it always renders.

Theorem numbers are derived, not stored. Both preview surfaces count the numbered environments in source order, skipping proof and abstract, and both ignore blocks hidden in code, quotes, callouts or indentation. The PDF gets its numbers from LaTeX's own `\newtheorem` counters. For top-level blocks, the preview and the PDF therefore agree as long as the same five numbered environments are used in the same order. Hidden blocks are the exception; the [syntax reference](../reference/syntax.md#theorem-like-blocks) gives the exact rule.

Labels follow a similar split. `\label` is noise in the preview and is removed there; it is meaningful to LaTeX and is preserved in export. References are not resolved in the preview, because doing so would mean reimplementing LaTeX's cross-reference model.

## Reading view's section model

Obsidian hands a post-processor one rendered section at a time, not the whole note. A theorem or proof may span several blank-line-separated sections, so reading view needs more context than one section provides.

The solution is a note-level scan: the plugin finds theorem blocks in the full note source, remembers which block starts in which section, renders the block once from source, and hides the continuation sections. That is why a multi-paragraph proof stays one block instead of becoming several.

The section model also keeps section-sign math faithful: reading view reads inline `§…§` formulas from the note source, so LaTeX escapes survive Markdown rendering. A `§§` block that is its own paragraph is read from the source too, which keeps row breaks.

## Local TeX and its trade-offs

TikZ and PDF features use the TeX distribution already installed on the computer. Nothing is bundled and nothing is uploaded; the plugin starts only `latexmk`/`pdflatex`/`lualatex`/`xelatex` and `dvisvgm`.

What this buys:

- Any package, font or library the local distribution provides, not a fixed browser subset.
- Output identical to running LaTeX by hand.
- No network access and no note content leaving the machine.

What it costs:

- Desktop only. Mobile cannot start these processes, so the plugin reports that instead of failing silently.
- A working TeX installation and `dvisvgm`; `latexmk` is strongly recommended.
- Compilation time on first render, mitigated by a disk cache for TikZ SVGs.
- Tool paths that may need configuring when TeX is not on `PATH`.

The cache key for a diagram covers the source, the block kind, the engine and the TikZ preamble. It does not cover the tool paths, so moving a TeX installation can require **Clear TikZ render cache**.

## Deliberate limits

TeX Notes is not a LaTeX IDE. Several omissions are design choices, not unfinished work:

- **No custom editor view.** The note stays a Markdown file, so Obsidian's editor, links and mobile support keep working.
- **No WYSIWYG source editing.** Live preview renders around the cursor; it does not hide the source permanently.
- **No SyncTeX.** PDF compilation is one-way; there is no click-to-source from the PDF.
- **No bibliography manager.** `latexmk` handles BibTeX when the document uses it.
- **A conservative converter.** Uncommon Markdown extensions are left alone or flattened rather than guessed at. Raw LaTeX is the escape hatch.
- **No outline integration.** `\section` is not a Markdown heading, so Obsidian's Outline, folding and heading links do not see it. The **Go to section** command gives in-note navigation from the parsed headings, but it does not change this limit.

These limits keep the implementation small enough to behave consistently across three rendering surfaces.

## Where the behaviour lives

| Concern | File |
| --- | --- |
| Plugin entry, commands, ribbon, menus | `src/main.ts` |
| Settings UI and defaults | `src/settings.ts` |
| Shortcut model, matching, expansion, tabstops | `src/snippets/` |
| Section-sign math scanner | `src/sectionMath.ts` |
| Section-command parsing | `src/render/latexBlocks.ts` |
| Section heading discovery and jump | `src/notes/sectionNavigation.ts` |
| Environment registry and theorem parsing | `src/render/environments.ts` |
| Reading-view rendering | `src/render/postProcessor.ts`, `src/render/theorem.ts`, `src/render/latexText.ts` |
| Live-preview decorations | `src/render/livePreview.ts` |
| Markdown to LaTeX conversion | `src/tex/convert.ts` |
| Export and compile workflow | `src/tex/exportService.ts`, `src/tex/exportFlow.ts` |
| TeX process control | `src/tex/tools.ts` |
| TikZ rendering and cache | `src/tex/tikzRenderer.ts` |
| Modals and pickers | `src/ui/` |
| Styling | `styles.css` |

The unit and DOM tests under `tests/` exercise the matcher, tabstops, converter, environment planner and both preview surfaces. They run with `bun test`; `tsconfig.json` typechecks the `src/` tree only.
