---
title: Theorem environments
author: TeX Notes
date: 2026-12-04
---

\begin{abstract}[Summary]
This example exercises the four requested environments: a theorem, a proof, a
definition and an abstract. The theorem and definition share one counter;
the proof and abstract are unnumbered.
\end{abstract}

\section{Theorem environments}

Put the cursor outside a block to see it rendered in live preview and switch to
reading view to check the same block. Export the note to `.tex` or PDF to check
the LaTeX output.

\begin{theorem}[Pythagoras]
In a right triangle with legs $a$ and $b$ and hypotenuse $c$,
\begin{equation}
a^2 + b^2 = c^2.
\end{equation}
\end{theorem} This sentence follows the theorem on the same line.

\begin{proof}[Proof of the theorem]
Draw the altitude to the hypotenuse. The two smaller triangles are both
similar to the original triangle.

Comparing the ratios of their sides gives
\begin{equation}
\frac{a}{c} = \frac{c - a'}{a},
\end{equation}
and the same argument for the other leg gives the identity.

Therefore $a^2 + b^2 = c^2$.
\end{proof}

\begin{definition}[Even number]
An integer $n$ is even when $n = 2k$ for some integer $k$.
\end{definition}

\section{Second numbered block}

\begin{theorem}
The definition above and this theorem should be numbered 2 and 3 in reading
view and live preview, matching the exported PDF.
\end{theorem}

The proof and abstract should have no number. The trailing sentence after the
first theorem, the multi-paragraph proof and the equation inside the theorem
body are deliberate checks for all three surfaces.
