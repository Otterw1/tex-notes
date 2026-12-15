# Render TikZ diagrams

TeX Notes compiles TikZ code with the TeX installation on your computer and converts the result to SVG with `dvisvgm`. Diagrams render in reading view and as a preview below the fence in live preview. Nothing is uploaded.

## Requirements

- Desktop Obsidian. Mobile shows an explanatory message instead.
- A TeX distribution with the selected engine (`pdflatex`, `lualatex` or `xelatex`).
- `dvisvgm`. It ships with TeX Live; on MiKTeX you may need to install it.

Check the installation with **Settings → TeX Notes → Test installation**. The test reports the engine, `latexmk` (optional) and `dvisvgm`. If a tool is not on `PATH`, set **TeX binary folder** and **dvisvgm path**.

## Insert a diagram

1. In any Markdown note, type `tikz` and press **Tab**, or write the fence by hand:

   ````markdown
   ```tikz
   \begin{tikzpicture}
     \draw[->] (0,0) -- (2,1);
     \node at (1,1.4) {$f$};
   \end{tikzpicture}
   ```
   ````

2. Click outside the block.
3. Wait for the first compile. The notice in the block reads **Rendering TikZ…** while `dvisvgm` runs.

**Reading view** replaces the code block with the diagram and adds a **Show TikZ source** disclosure. **Live preview** keeps the fence editable and shows the diagram below it.

You can omit the `tikzpicture` environment and write drawing commands directly; TeX Notes wraps them for you:

````markdown
```tikz
\draw (0,0) circle (1);
```
````

A diagram that uses `axis`, `circuitikz`, `tikzcd` or `chemfig` is detected automatically, and the matching package is loaded. If the source already contains a `tikzpicture`, `axis`, `circuitikz` or `tikzcd` environment, it is used as written.

## Use a latex fence

A ```` ```latex ```` fence is compiled as an `article` document instead of a standalone picture. Use it for a small piece of LaTeX that is not a TikZ picture, for example a theorem or an aligned formula.

````markdown
```latex
\begin{align*}
  (a+b)^2 &= a^2 + 2ab + b^2 \\
  (a-b)^2 &= a^2 - 2ab + b^2
\end{align*}
```
````

The fence is rendered in reading view. Live preview renders `tikz` fences only; a `latex` fence stays as source while editing.

## Add packages and libraries

TeX Notes loads TikZ, `amsmath`, `amssymb` and a set of common TikZ libraries in every picture:

```latex
\usetikzlibrary{arrows.meta,positioning,calc,decorations.pathreplacing,
  decorations.markings,patterns,shapes.geometric,shapes.misc,angles,quotes,
  through,intersections,fit,backgrounds,mindmap,trees}
```

Add anything else in **Settings → TeX Notes → TikZ preamble**. The text is inserted into every TikZ document, before `\begin{document}`:

```latex
\usepackage{siunitx}
\usetikzlibrary{decorations.pathmorphing}
\tikzset{my style/.style={draw=red, thick}}
```

The preamble is part of the render cache key, so changing it makes existing diagrams recompile.

## Rendering and caching

- Results are cached in memory and on disk. The disk cache lives in the plugin folder, under `cache/`, with one SVG per source hash.
- The hash covers the block kind (`tikz` or `latex`), the selected engine, the TikZ preamble and the source. It does not cover the TeX binary folder or the `dvisvgm` path. If you move your TeX installation, run **Clear TikZ render cache** once so diagrams are rebuilt with the new tools.
- **Clear TikZ render cache** is available in the command palette and in settings. It deletes the cached SVGs and forces a recompile on the next render. It does not delete your notes.
- **Invert diagrams in dark mode** applies a CSS inversion to rendered diagrams so black lines stay visible on dark themes. It does not change the SVG file.
- Rendering is lazy: a live-preview diagram is compiled when its decoration is built, and the widget reuses the cached SVG when you scroll back.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| **TikZ rendering needs desktop Obsidian…** | Obsidian mobile | Render on desktop; the note still opens on mobile |
| **dvisvgm was not found** | `dvisvgm` is not installed or not on `PATH` | Install it, or set **dvisvgm path** |
| **The LaTeX engine was not found** | TeX is missing or not on `PATH` | Install TeX Live/MiKTeX, or set **TeX binary folder** |
| `LaTeX failed: …` with a package error | The source needs a package that is not loaded | Add it to **TikZ preamble** |
| `Undefined control sequence` in a library command | The library is not loaded | Add `\usetikzlibrary{…}` to **TikZ preamble** |
| A diagram still shows an old version after changing the TeX installation | The cache key does not include the tool paths | Run **Clear TikZ render cache** |
| The block shows **TikZ rendering is turned off…** | **Render TikZ blocks** is disabled | Enable it in settings |
| A `latex` fence stays as source in live preview | Live preview renders `tikz` fences only | Switch to reading view, or use a `tikz` fence |
| Diagram is black on a dark theme | Inversion is disabled | Enable **Invert diagrams in dark mode** |
| First render is slow | Every unique source compiles LaTeX | Wait for the cache; later renders are fast |

On failure, the reading-view block shows the error title and text. When the compiler produced output, a **Show compiler log** disclosure contains it. Live preview shows the error text below the fence. Correct the source or the preamble and click outside the block again.

For the export-side TikZ behaviour — how a `tikz` fence becomes raw LaTeX in a PDF — see [Markdown to LaTeX export](../reference/export.md#code-and-raw-latex).
