# Your first TeX note

This tutorial walks you from an empty vault to a compiled PDF. You will create a `.tex.md` note, expand shortcuts, write math and a theorem, render a diagram, and export the result. Work through the steps in order; each one ends with something you can check.

**Before you start**

- TeX Notes is installed and enabled. If not, follow the [installation steps](../README.md#install).
- You are using Obsidian 1.6 or newer.
- Steps 1–4 and 6 work on desktop and mobile. Steps 5 and 7 need desktop Obsidian and a TeX distribution; skip them if you do not have those.

You do not need to know LaTeX to finish this tutorial. You do need to type a few commands exactly.

## Step 1: Create the note

1. Open the command palette and run **TeX Notes: New TeX note (.tex.md)**. You can also click the new-note ribbon icon.
2. Open the new `Untitled.tex.md` file. It contains frontmatter (with today's date) and one `\section` command:

   ```markdown
   ---
   title: Untitled
   author:
   date: 2026-12-07
   ---

   \section{Untitled}
   ```

3. Replace both occurrences of `Untitled` with `Waves`. The `title` field is used in the exported document; the `\section` command is the visible heading.

**Checkpoint:** the file is called `Untitled.tex.md` but the heading says Waves. The filename and the document title are independent.

> **Why `.tex.md`?** Obsidian sees the `.md` extension, so the note is indexed, linked, searched and rendered like any other Markdown note. The `.tex` part marks the LaTeX intent and gives export a predictable name. See [Design and rendering model](../explanation/design.md#why-texmd).

## Step 2: Expand a shortcut

1. Click at the end of the `\section{Waves}` line, press Enter twice, and type `sec`.
2. Press **Tab**. The text is replaced by a complete section:

   ```latex
   \section{Title}

   ```

   The word `Title` is selected. On desktop, a status-bar hint showed `Tab → sec` before you pressed Tab.

3. Type `Derivation` to replace the selected title.
4. Press **Tab** again. The caret moves to the empty cursor stop below the section.

**Checkpoint:** you now have `\section{Derivation}` followed by a blank line and the caret. Shortcuts can insert a single symbol or an entire structure. The next step adds math.

## Step 3: Write math

1. Type this sentence:

   ```markdown
   The wave equation is $u_{tt} = c^2 u_{xx}$.
   ```

2. On a new line, type `$$` and press Enter, then type `u(x,t) = f(x - ct) + g(x + ct)` and close the block with `$$`.
3. Inside either formula, type `alpha` and then a space. The word becomes `\alpha`, because the starter library expands Greek letters automatically after a delimiter.

**Checkpoint:** the inline formula and the display formula render as math as you type. Shortcuts fire inside `$…$`, `$$…$$`, `§…§`, `§§…§§` and LaTeX math environments, but never inside code blocks.

You can use section-sign math in any Markdown note, not only `.tex.md` files:

```markdown
The identity §e^{i\pi} + 1 = 0§ holds.
```

If `§` is awkward to type, copy it from this page. [Syntax](../reference/syntax.md#section-sign-math) explains when to use `§…§` instead of `$…$`.

## Step 4: Add a theorem and a proof

1. On a new line, type `theorem` and press **Tab**. The shortcut inserts:

   ```latex
   \begin{theorem}[Name]

   \end{theorem}
   ```

   The caret lands in the body. The optional title is the next cursor stop.

2. Type a statement, for example `For any twice differentiable $f$, the wave equation has a travelling-wave solution.`
3. Press **Tab** and type `Travelling waves` to replace `Name`, then click outside the block.

**Checkpoint:** once the cursor leaves the block, live preview replaces the source with a numbered theorem block. The number is 1, and the title is shown in parentheses as *Travelling waves*.

4. Below the theorem, type `proofenv` and press **Tab**, write a one-line proof, and click outside.

**Checkpoint:** the proof is labelled *Proof.* without a number, and a ∎ mark appears at its end. The theorem counter did not move.

Switch to reading view (the book icon, or **Toggle reading view** in the command palette). The same blocks appear, with the same numbers.

> Theorem bodies are LaTeX, not Markdown. Use `$…$` for math and commands such as `\textbf{…}` for emphasis. Lists and `**bold**` inside a theorem stay literal. [Write theorem-like blocks](../how-to/write-theorem-blocks.md) covers multi-paragraph proofs and the numbering rules.

## Step 5: Render a diagram

Skip this step on mobile or if you do not have TeX installed.

1. Make sure **Settings → TeX Notes → TeX installation → Test installation** reports a working engine and `dvisvgm`.
2. On a new line, type `tikz` and press **Tab**. The shortcut inserts an empty fenced block.
3. Replace the empty line with:

   ```latex
   \draw[->] (0,0) -- (2,1);
   \node at (1,1.4) {$f$};
   ```

4. Click outside the block.

**Checkpoint:** the diagram appears below the fence after the first compile. The first render is slower; later renders of the same source come from the cache. The fence stays editable.

## Step 6: Export the LaTeX source

1. With the note open, run **TeX Notes: Export note to .tex**.
2. Find `Untitled.tex` beside the note. Open it.

**Checkpoint:** the file is a complete LaTeX document. The frontmatter title and date became `\title` and `\date`; the Markdown prose became paragraphs; the section command is unchanged; `$…$` and `$$…$$` survive; the theorem and proof environments kept their titles. The generated file starts with a comment telling you to edit the `.tex.md` source instead.

## Step 7: Compile a PDF

1. Run **TeX Notes: Compile note to PDF**.
2. Wait for the notice. If **Open PDF after compiling** is on, the PDF opens in Obsidian.

**Checkpoint:** `Untitled.pdf` sits beside the `.tex` file. If compilation fails, a modal shows the compiler log; the `.tex` file is still written so you can inspect it. The most common causes are a missing LaTeX package, an unclosed environment in raw LaTeX, or an image path the compiler cannot resolve.

## What you built

You used the plugin's main features:

- Shortcuts expanded in text and math.
- Section commands and math environments rendered in both editing modes.
- A theorem and proof rendered with shared numbering.
- TikZ compiled locally to SVG.
- The note exported to standalone LaTeX and compiled to PDF.

## Where to go next

- **Make your own shortcuts:** [Create and manage shortcuts](../how-to/create-and-manage-shortcuts.md).
- **Write more structure:** [Write theorem-like blocks](../how-to/write-theorem-blocks.md) and [Syntax](../reference/syntax.md).
- **Tune the output:** [Settings](../reference/settings.md) and [Markdown to LaTeX export](../reference/export.md).
- **Fix a failed compile:** [Export LaTeX and compile PDFs](../how-to/export-and-compile.md#read-a-failed-compile).
