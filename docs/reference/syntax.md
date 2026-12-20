# Syntax

This page is the dictionary of what TeX Notes recognises, where it renders, and what it leaves alone. It covers section-sign math, LaTeX section commands, math environments, theorem-like blocks and inline text commands.

## What renders where

| Syntax | Ordinary `.md` reading view | Ordinary `.md` live preview | `.tex.md` reading view | `.tex.md` live preview | Export |
| --- | --- | --- | --- | --- | --- |
| `§…§`, `§§…§§` | Yes | Yes | Yes | Yes | Converted to `$…$` / `$$…$$` |
| `\section{…}` and relatives | No | No | Heading | Heading | `\section{…}` |
| Math environments | No | No | Display math | Source plus preview | Preserved |
| Theorem-like environments | No | No | Labelled block | Block or source | Preserved |
| `\textbf{…}` and four relatives | No | No | Inline element | In headings and theorem blocks | Preserved |
| `$…$`, `$$…$$` | Obsidian | Obsidian | Obsidian | Obsidian | Preserved |

"Ordinary `.md`" means any Markdown note whose path does not end in `.tex.md`. Section-sign math is the only rendering feature that works there.

## Section-sign math

Use `§` when `$` is inconvenient or already claimed by a template.

```markdown
Inline: §e^{i\pi} + 1 = 0§

Display:
§§
\begin{aligned}
  (a+b)^2 &= a^2 + 2ab + b^2 \\
  (a-b)^2 &= a^2 - 2ab + b^2
\end{aligned}
§§
```

Rules:

- `§…§` is inline and closes on the same line. A line break before the closing sign means the opener is not a delimiter.
- `§§…§§` is display math and may span lines.
- An unmatched delimiter stays literal text, and scanning resumes after it so later valid formulas still render.
- `\§` is an escaped literal section sign. Reading view and export show `§`; live preview leaves `\§` as typed so the escape stays visible while editing.
- Inside a formula, `\S` is LaTeX's own section sign; it is unrelated to the delimiter.
- Code fences and inline code are ignored.
- Link targets are ignored: inline destinations, reference definitions (`[ref]: https://example.com/§bad§`), Markdown autolinks (`<https://example.com/§bad§>`) and Obsidian wiki-link targets (`[[Note §bad§]]`) never become math. Link text and wiki-link aliases still render section-sign math.
- Existing `$…$`, `$$…$$`, `\(…\)` and `\[…\]` math is protected during scanning, so a `§` inside dollar math cannot pair with a real delimiter.

### Blank lines and paragraphs

Keep a `§§` block inside one Markdown paragraph. Line breaks are fine; a blank line ends the paragraph in reading view, so the closing delimiter ends up in a different section and the block is not recognised. Live preview and export read the source and keep blank lines inside a block.

### Reading view and source

Reading view reads inline `§…§` from the note source, matching live preview and export. LaTeX escapes such as `\{` or `\,` are kept, and Markdown outside the delimiters still renders normally.

A top-level `§§` block that is its own paragraph is read from the note source too, so row breaks (`\\`) survive.

### Smoke test

Paste this line into a Markdown note:

```markdown
Inline §\{x \mid x > 0\}§, split §a*b*c§, and [site](https://example.com/§bad§) with §good\,x§.
```

Check the same note in all three places:

- **Reading view:** the escapes show `{x | x > 0}` and `good x` (with the thin space from `\,`); `a*b*c` is one formula; the URL's `§bad§` is not math; the link text stays `site`.
- **Live preview:** with the cursor off the line, it shows the same results; the link target stays `https://example.com/§bad§`.
- **PDF export:** the `.tex` keeps the escapes, renders `a*b*c` as one formula, leaves the URL range out of math, and the PDF shows the same formulas and link text.

### Failure behaviour

If MathJax cannot render a range, TeX Notes shows the source instead of deleting the text; reading view also keeps the delimiters. A broken formula stays visible and editable.

See [`examples/section-math.md`](../../examples/section-math.md) for a note that checks inline, multiline, escaped, Markdown-split and link-URL section-sign math, and export.

## LaTeX section commands

Only `.tex.md` notes render these commands. Each command must occupy its own line, with nothing but whitespace and an optional trailing `\label{…}` around it.

```latex
\section{Introduction}
\subsection[Short title]{A longer subsection title}\label{sec:intro}
\section*{Unnumbered}
```

Supported commands and the heading level they produce:

| Command | Heading level |
| --- | --- |
| `\part` | 1 |
| `\chapter` | 1 |
| `\section` | 1 |
| `\subsection` | 2 |
| `\subsubsection` | 3 |
| `\paragraph` | 4 |
| `\subparagraph` | 5 |

Details:

- Starred forms (`\section*`) are accepted. Starring removes the number in LaTeX; the preview never shows numbers, so the visual result is the same in Obsidian.
- The optional short title (`[...]`) is accepted but not displayed. The full title is shown.
- A trailing `\label{…}` is allowed, hidden in the preview, and preserved in export.
- Inline math in a title is rendered in both views.
- In live preview, the command line is replaced by a heading while the cursor is outside it. Put the cursor on the line to edit the raw command.
- In reading view, the command paragraph is replaced by a heading.

### Outline limitation

These are not Markdown headings in Obsidian's model. They do not appear in Obsidian's Outline pane, they are not foldable as headings, and `[[Note#Section]]` links do not resolve to them. Use **TeX Notes: Go to section** to jump between section commands inside a `.tex.md` note, or Markdown headings (`#`, `##`) if you need Obsidian's own navigation. Export converts Markdown headings to `\section` and relatives.

## Math environments

Only `.tex.md` notes render these environments. Each must be a complete block, with only whitespace before and after it in its paragraph.

| Environment | Rendered as |
| --- | --- |
| `math`, `displaymath` | Display math, body unchanged |
| `equation`, `equation*` | Display math, body unchanged |
| `align`, `align*` | `aligned` |
| `flalign`, `flalign*` | `aligned` |
| `multline`, `multline*` | `aligned` |
| `eqnarray`, `eqnarray*` | `aligned` |
| `split` | `aligned` |
| `alignat`, `alignat*` | `alignedat{n}` when a column count is present, otherwise `aligned` |
| `gather`, `gather*` | `gathered` |
| `cases` | `cases` |

The mapping exists because MathJax, which Obsidian uses, does not accept every LaTeX display environment inside a document. The conversion is for display only; the exported source keeps the original environment name.

Details:

- `\label{…}` is removed from the preview and kept in export.
- In reading view, the whole paragraph is replaced by display math.
- In live preview, the source stays visible and the rendered formula appears below it, so the environment remains easy to edit.
- A trailing sentence after `\end{…}` on the same line prevents live preview from decorating the block. Put the environment on its own lines.
- The preview does not add equation numbers. LaTeX numbers `equation`, `align` and similar environments in the PDF.
- Display environments inside a theorem body are rendered by the theorem renderer as well.

## Theorem-like blocks

Only `.tex.md` notes render these blocks.

| Environment | Label | Shares the counter |
| --- | --- | --- |
| `theorem` | Theorem | Yes |
| `lemma` | Lemma | Yes |
| `corollary` | Corollary | Yes |
| `definition` | Definition | Yes |
| `example` | Example | Yes |
| `proof` | Proof | No |
| `abstract` | Abstract | No |

Syntax:

```latex
\begin{theorem}[Optional title]
Body, with $math$ and \textbf{text commands}.
\end{theorem}
```

Rules:

- The opening command must start at column 0–3 on its own line. Four or more spaces make it an indented code block; `>` makes it a blockquote or callout. Neither renders or counts in the preview.
- The optional title may be on the `\begin` line or on the next line.
- The closing command must use the same environment name.
- A block may span blank-line-separated paragraphs. Reading view renders it once and hides its continuation sections.
- Display math environments inside the body render as display math.
- `\label{…}` inside the body is hidden in the preview and preserved in export.
- The body is LaTeX, not Markdown. `**bold**`, lists and headings stay literal. Use `\textbf{…}`, `\emph{…}` and display environments.
- Numbered blocks count in source order across the whole note. Proof and abstract never take a number.
- The preview number and the PDF number normally match, because both count the same five environments in the same order. They can diverge when a hidden block is exported as raw LaTeX: an indented or blockquoted theorem, or one inside a `latex` or `tex` fence, is still numbered by LaTeX.

For the writer-facing procedure, see [Write theorem-like blocks](../how-to/write-theorem-blocks.md).

## Inline text commands

Five LaTeX text commands become HTML elements:

| Command | Element |
| --- | --- |
| `\textbf{…}` | `<strong>` |
| `\textit{…}` | `<em>` |
| `\emph{…}` | `<em>` |
| `\underline{…}` | `<u>` |
| `\texttt{…}` | `<code>` |

Where they work:

- Reading view of a `.tex.md` note, in ordinary text.
- Section headings and theorem headers/bodies in both views, because those are rendered by the plugin.
- Not in ordinary prose in live preview, and not in ordinary Markdown notes.

Limitations:

- The argument cannot contain braces. `\textbf{a \emph{b}}` is not parsed as nested formatting.
- Only these five commands are recognised. `\textsc`, `\textsf`, `\textrm` and custom macros stay raw.
- Export leaves the commands intact, so LaTeX typesets them normally in the PDF.

## What stays raw

TeX Notes is not a LaTeX engine. These constructs are left as source in the preview and, where the exporter recognises them, passed to LaTeX for the PDF:

| Construct | Preview | Export |
| --- | --- | --- |
| `\ref{…}`, `\eqref{…}`, `\cref{…}` | Literal text | Preserved; resolved by LaTeX (load `cleveref` yourself) |
| `\cite{…}`, `\bibliography{…}` | Literal text | Preserved; resolved by BibTeX/`latexmk` |
| `\footnote{…}` | Literal text | Preserved |
| `\input{…}`, `\include{…}` | Literal text | Preserved; resolved from the note folder |
| `\includegraphics{…}` | Literal text | Preserved |
| Custom macros and `\newcommand` | Literal text | Preserved |
| Environments not listed above | Literal text | Raw environment block preserved |
| Markdown inside a theorem | Literal text | Passed through as LaTeX text |
| HTML | Obsidian's behaviour | Tags stripped, inner text kept |

Labels are the exception: `\label` is removed from theorem and math previews but preserved in export.

For how each construct becomes LaTeX, see [Markdown to LaTeX export](export.md).
