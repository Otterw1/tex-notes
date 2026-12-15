# § Math example

A small note for checking section-sign math. Drop it into any vault: no
`.tex.md` name is needed, because `§…§` and `§§…§§` work in every Markdown note.

## Inline

The identity §e^{i\pi} + 1 = 0§ holds, and §\frac{a+b}{2}§ is the midpoint of
§a§ and §b§. LaTeX shortcuts expand inside these as they do in `$…$`.

## Escaped LaTeX

Escapes inside inline math stay intact in every view: §\{x \mid x > 0\}§ and
§a\,b§ must show the same formula in reading view, live preview and the PDF.

## Smoke test

This line checks inline escapes, a Markdown-split formula, a link URL containing
a section-sign range, and a formula after it:

Inline §\{x \mid x > 0\}§, split §a*b*c§, and [site](https://example.com/§bad§) with §good\,x§.

## Multiline display

§§
\begin{aligned}
  (a+b)^2 &= a^2 + 2ab + b^2 \\
  (a-b)^2 &= a^2 - 2ab + b^2
\end{aligned}
§§

Keep a display block in one Markdown paragraph: line breaks are fine, blank
lines split the paragraph in reading view.

## Escaped section sign

Write \§ for a literal sign: this line shows \§ as text instead of opening math.
Reading view shows the literal sign; live preview shows the backslash too, so
the escape stays visible and editable.

## Exported § math

Run **TeX Notes: Export note to .tex** with this note open. In the generated
`section-math.tex`, check that the identity above became `$…$` math, the
aligned system became a `$$` block, and the escaped sign became a plain `§` in
its sentence. Section signs elsewhere in that file are literal prose, not
delimiters.
