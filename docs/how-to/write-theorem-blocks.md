# Write theorem-like blocks

TeX Notes renders seven LaTeX environments as labelled blocks in reading view and live preview, and preserves them in exported LaTeX: `theorem`, `lemma`, `corollary`, `definition`, `example`, `proof` and `abstract`. This guide shows the syntax, the numbering rules and the constraints that decide whether a block renders.

Theorem blocks only render in `.tex.md` notes. They are not processed in ordinary Markdown notes.

## Write the block

1. Put the opening command at the start of a line, at the top level of the note:

   ```latex
   \begin{theorem}[Pythagoras]
   In a right triangle with legs $a$ and $b$ and hypotenuse $c$,
   \begin{equation}
   a^2 + b^2 = c^2.
   \end{equation}
   \end{theorem}
   ```

2. Write the body as LaTeX. Inline math, display math and the supported text commands work.
3. Add an optional title in square brackets. It may sit on the `\begin` line, or on the next line:

   ```latex
   \begin{theorem}
   [Pythagoras]
   ...
   \end{theorem}
   ```

   Both forms render the same. Export writes the title on the `\begin` line.
4. Click outside the block, or switch to reading view.

The rendered header reads **Theorem 1 (Pythagoras).** The body is set as several paragraphs, and the display math inside it is rendered as math rather than literal text.

## Numbering

Five environments share one note-wide counter, in source order:

| Environment | Header | Numbered |
| --- | --- | --- |
| `theorem` | Theorem | Yes |
| `lemma` | Lemma | Yes |
| `corollary` | Corollary | Yes |
| `definition` | Definition | Yes |
| `example` | Example | Yes |
| `proof` | Proof | No |
| `abstract` | Abstract | No |

A `definition` after a `theorem` is number 2. A `proof` between them does not change either number. For top-level blocks, the same order appears in the exported PDF, because the converter defines the five numbered environments with a shared `theorem` counter.

In the preview, only blocks that actually render are counted. A block inside a code fence, a blockquote, a callout, or indented by four or more spaces is neither rendered nor counted there.

That is a preview rule, not a LaTeX rule. A hidden block exported as raw LaTeX can shift the PDF numbers without changing the preview; [Syntax](../reference/syntax.md#theorem-like-blocks) gives the exact rule.

## Multi-paragraph bodies

Separate paragraphs with a blank line. The block may span several Markdown paragraphs; reading view hides the continuation sections after rendering the whole block once.

```latex
\begin{proof}
Draw the altitude to the hypotenuse. The two smaller triangles are both
similar to the original triangle.

Comparing the ratios of their sides gives
\begin{equation}
\frac{a}{c} = \frac{c - a'}{a},
\end{equation}
and the same argument for the other leg gives the identity.

Therefore $a^2 + b^2 = c^2$.
\end{proof}
```

Display math environments inside the body are rendered as blocks, not as literal text. `\label{…}` commands are removed from the preview but kept in the exported source.

## Titles and special environments

- **Theorem-like environments** show the optional title in parentheses after the number: **Lemma 4 (Zorn).**
- **Proof** treats the optional title as a replacement heading, matching `amsthm`. `\begin{proof}[Proof of the theorem]` renders as **Proof of the theorem.** rather than **Proof (Proof of the theorem).**
- **Proof** ends with a ∎ mark in reading view and live preview. LaTeX adds its own QED mark in the PDF.
- **Abstract** has no number and no trailing period. In the preview, its optional title appears in parentheses like the other environments. The exported abstract has no optional argument, so the title becomes a centred italic line at the top of the abstract.

## Edit and preview

Live preview replaces the source with the rendered block only while the cursor is outside it. Put the cursor anywhere in the block to get the raw LaTeX back, edit it, then move the cursor away to render it again.

Reading view always shows the rendered block. To edit, return to the editor; the source is the single source of truth.

The setting **Live preview for LaTeX blocks** turns this rendering off for all `.tex.md` notes. Reading view rendering is always on.

## Labels and references

Labels survive export:

```latex
\begin{theorem}[Main result]\label{thm:main}
...
\end{theorem}

See Theorem \ref{thm:main}.
```

In reading view and live preview, `\label` is hidden and `\ref` is not resolved: it stays as literal text. In the exported document, `\label` is preserved and `\ref` is resolved by LaTeX. Symbolic references such as `\cref` need `cleveref` in **Extra preamble**; export does not add it for you.

Section numbering is not added in the preview either. The PDF gets its section and equation numbers from LaTeX.

## Body rules

The body is LaTeX source with two additions: `$…$` / `§…§` math is rendered, and five text commands are turned into HTML (`\textbf`, `\textit`, `\emph`, `\underline`, `\texttt`). Everything else is inserted as text.

This means:

- Use `\textbf{…}` for bold, not `**…**`. Markdown emphasis inside a theorem stays literal.
- Use `\begin{itemize}…\end{itemize}` only if you accept that it will appear as raw text in the preview. Lists are not turned into LaTeX lists in the preview; export preserves the environment unchanged.
- Do not put Markdown headings or tables inside a theorem body.
- Keep the block top-level. Indenting it four spaces makes it an indented code block in Markdown, and prefixing it with `>` makes it a blockquote or callout. Neither renders.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Block stays as raw text | Note is not `.tex.md` | Rename the file to end in `.tex.md` |
| Block stays raw in live preview | The cursor is inside it | Click outside the block |
| Block is not rendered or numbered | It is indented four or more spaces, inside a blockquote or callout, or inside a code fence | Move it to the top level, at column 0 |
| Preview numbers are off by one | A block is hidden inside a quote, fence or indentation and is not counted in the preview | Make the hidden block top-level or remove it |
| PDF numbers differ from the preview | A hidden block was exported as raw LaTeX (indentation, blockquote or `latex`/`tex` fence) and LaTeX numbered it | Move or remove the block, or put it in a plain code fence if it is only an example |
| `\ref` shows as literal text | Preview does not resolve references | Check the PDF, where LaTeX resolves it |
| `\cref` is undefined in the PDF | `cleveref` is not loaded | Add `\usepackage{cleveref}` to **Extra preamble** |
| Proof has no QED mark | The stylesheet is missing or a theme hides the pseudo-element | Reinstall `styles.css` beside `main.js` |
| Abstract title is missing in the PDF | The title was written after the body began | Keep the optional title on the `\begin` line or the line immediately after it |

See [`examples/theorem-environments.tex.md`](../../examples/theorem-environments.tex.md) for a note that exercises theorem, proof, definition and abstract blocks, shared numbering, a trailing sentence after a block, and display math inside a theorem.

For the exact environment list and the rendering rules shared by all surfaces, see [Syntax](../reference/syntax.md#theorem-like-blocks).
