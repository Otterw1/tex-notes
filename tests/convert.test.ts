import { describe, expect, test } from "bun:test";
import { escapeLatexText, inlineToLatex, markdownToLatex, splitFrontmatter } from "../src/tex/convert";

describe("frontmatter", () => {
  test("reads title, author and date", () => {
    const parsed = splitFrontmatter("---\ntitle: My Notes\nauthor: Ada\ndate: 2026-12-04\n---\n\n# Hello");
    expect(parsed.frontmatter.title).toBe("My Notes");
    expect(parsed.frontmatter.author).toBe("Ada");
    expect(parsed.body.trim()).toBe("# Hello");
  });

  test("reads frontmatter after a UTF-8 BOM", () => {
    const parsed = splitFrontmatter("\uFEFF---\ntitle: BOM Note\n---\nBody");
    expect(parsed.frontmatter.title).toBe("BOM Note");
    expect(parsed.body.trim()).toBe("Body");
  });
});

describe("inline conversion", () => {
  test("preserves math exactly", () => {
    expect(inlineToLatex("energy $E = m c^2$ here")).toBe("energy $E = m c^2$ here");
    expect(inlineToLatex("$$\\int_0^1 x\\,dx$$")).toBe("$$\\int_0^1 x\\,dx$$");
  });

  test("escapes text but not inserted commands", () => {
    expect(inlineToLatex("50% of a_b & c")).toBe("50\\% of a\\_b \\& c");
    expect(inlineToLatex("**bold** and *italic*")).toBe("\\textbf{bold} and \\emph{italic}");
  });

  test("keeps LaTeX commands in prose", () => {
    expect(inlineToLatex("\\textbf{Hello}")).toBe("\\textbf{Hello}");
  });

  test("converts section-sign math to ordinary dollar math", () => {
    expect(inlineToLatex("§x^2§")).toBe("$x^2$");
    expect(inlineToLatex("§§\nx + y\n§§")).toBe("$$x + y$$");
    expect(inlineToLatex("a §x§ and §§y§§ b")).toBe("a $x$ and $$y$$ b");
  });

  test("keeps section signs inside code and existing math literal", () => {
    expect(inlineToLatex("`§x§`")).toBe("\\texttt{§x§}");
    expect(inlineToLatex("$§x§$")).toBe("$§x§$");
    expect(inlineToLatex("\\§literal")).toBe("§literal");
  });

  test("exports a multiline display block before Markdown block rules", () => {
    const tex = markdownToLatex("§§\n\\begin{aligned}\nx &= 1 \\\\\n- y &= 2\n§§\n");
    expect(tex).toContain("$$\n\\begin{aligned}\nx &= 1 \\\\\n- y &= 2\n$$");
    expect(tex).not.toContain("\\begin{itemize}");
  });

  test("exports a display block containing blank lines as one unit", () => {
    const tex = markdownToLatex("§§\nx = 1\n\ny = 2\n§§\n");
    expect(tex).toContain("$$\nx = 1\n\ny = 2\n$$");
  });

  test("ignores an escaped display closer in export", () => {
    const tex = markdownToLatex("§§\nx\n\\§§\ny\n§§\n");
    expect(tex).toContain("$$\nx\n\\§§\ny\n$$");
  });

  test("keeps escaped dollars escaped", () => {
    expect(inlineToLatex("costs \\$5 and \\$6")).toBe("costs \\$5 and \\$6");
    expect(inlineToLatex("$x$ costs \\$5")).toBe("$x$ costs \\$5");
  });

  test("converts Obsidian image embeds", () => {
    expect(inlineToLatex("![[diagram.png]]")).toBe("\\includegraphics[width=0.8\\linewidth]{diagram.png}");
    expect(inlineToLatex("![[diagram.png|300]]")).toContain("{diagram.png}");
    expect(inlineToLatex("![[Some Note]]")).toBe("Some Note");
  });

  test("quotes image paths that contain spaces", () => {
    expect(inlineToLatex("![[my image.png]]")).toBe('\\includegraphics[width=0.8\\linewidth]{"my image.png"}');
  });

  test("turns remote images into links instead of broken includegraphics", () => {
    expect(inlineToLatex("![diagram](https://example.com/a.png)")).toBe(
      "\\href{https://example.com/a.png}{diagram}"
    );
  });

  test("uses a resolver for vault-relative images", () => {
    expect(
      inlineToLatex("![[attachments/diagram.png]]", {
        resolveImagePath: () => "C:\\vault\\attachments\\diagram.png",
      })
    ).toBe("\\includegraphics[width=0.8\\linewidth]{C:/vault/attachments/diagram.png}");
  });

  test("converts links and inline code", () => {
    expect(inlineToLatex("[site](https://example.com/a_b)")).toBe("\\href{https://example.com/a\\_b}{site}");
    expect(inlineToLatex("`a_b`")).toBe("\\texttt{a\\_b}");
  });

  test("keeps section signs in link URLs out of section math", () => {
    expect(inlineToLatex("[site](https://example.com/§bad§) and §good\\,x§.")).toBe(
      "\\href{https://example.com/\\%C2\\%A7bad\\%C2\\%A7}{site} and $good\\,x$."
    );
    expect(inlineToLatex("[site](https://example.com/a_(b)_§bad§)")).toBe(
      "\\href{https://example.com/a\\_(b)\\_\\%C2\\%A7bad\\%C2\\%A7}{site}"
    );
    expect(inlineToLatex("[§x§](https://example.com/a_b)")).toBe("\\href{https://example.com/a\\_b}{$x$}");
  });

  test("keeps section signs in Markdown autolinks out of section math", () => {
    expect(inlineToLatex("<https://example.com/§bad§> and §good\\,x§.")).toBe(
      "\\href{https://example.com/\\%C2\\%A7bad\\%C2\\%A7}{https://example.com/§bad§} and $good\\,x$."
    );
    expect(inlineToLatex("<https://example.com/§§bad§§> and §good§.")).toBe(
      "\\href{https://example.com/\\%C2\\%A7\\%C2\\%A7bad\\%C2\\%A7\\%C2\\%A7}{https://example.com/§§bad§§} and $good$."
    );
    const tex = markdownToLatex("<https://example.com/§bad§> and §good\\,x§.\n");
    expect(tex).toContain(
      "\\href{https://example.com/\\%C2\\%A7bad\\%C2\\%A7}{https://example.com/§bad§} and $good\\,x$."
    );
    expect(tex).not.toContain("$bad$");
  });

  test("still renders section math inside labels that contain autolink-like text", () => {
    expect(inlineToLatex("[[Note|<https://example.com/§alias§>]] and §good§.")).toBe(
      "<https://example.com/$alias$> and $good$."
    );
    expect(inlineToLatex("[<https://example.com/§label§>](https://example.com)")).toBe(
      "\\href{https://example.com}{<https://example.com/$label$>}"
    );
  });

  test("keeps reference-style link destinations out of section math", () => {
    expect(inlineToLatex("[site][ref] and §good\\,x§.\n\n[ref]: https://example.com/§bad§")).toBe(
      "[site][ref] and $good\\,x$.\n\n[ref]: https://example.com/§bad§"
    );
    expect(inlineToLatex("[site][ref]\n[ref]: https://example.com/§bad§")).toBe(
      "[site][ref]\n[ref]: https://example.com/§bad§"
    );
    expect(inlineToLatex("[ref]: <https://example.com/§bad§>")).toBe(
      "[ref]: <https://example.com/§bad§>"
    );
    expect(inlineToLatex("> [ref]: https://example.com/§bad§")).toBe(
      "> [ref]: https://example.com/§bad§"
    );
    expect(inlineToLatex("- [ref]: https://example.com/§bad§")).toBe(
      "- [ref]: https://example.com/§bad§"
    );
    const tex = markdownToLatex(
      "[a]: https://example.com/§bad§\n[b]: https://example.com/§worse§\n\n§good\\,x§\n"
    );
    expect(tex).toContain("[a]: https://example.com/§bad§");
    expect(tex).toContain("[b]: https://example.com/§worse§");
    expect(tex).toContain("$good\\,x$");
    expect(tex).not.toContain("$bad$");
    expect(tex).not.toContain("$worse$");
  });

  test("keeps Obsidian wiki-link targets out of section math", () => {
    expect(inlineToLatex("[[Note §bad§]] and §good\\,x§.")).toBe("Note §bad§ and $good\\,x$.");
    expect(inlineToLatex("[[Note §bad§|§good\\,x§]]")).toBe("$good\\,x$");
    expect(inlineToLatex("![[diagram-§bad§.png]]")).toBe(
      "\\includegraphics[width=0.8\\linewidth]{diagram-\\%C2\\%A7bad\\%C2\\%A7.png}"
    );
  });

  test("keeps link targets out of section math in theorem export", () => {
    const tex = markdownToLatex(
      "\\begin{theorem}\nSee <https://example.com/§auto§>, [[Note §bad§]] and §good\\,x§.\n\n[ref]: https://example.com/§bad§\n\\end{theorem}\n"
    );
    expect(tex).toContain("See <https://example.com/§auto§>, [[Note §bad§]] and $good\\,x$.");
    expect(tex).toContain("[ref]: https://example.com/§bad§");
    expect(tex).not.toContain("$auto$");
    expect(tex).not.toContain("$bad$");
  });

  test("escapes lone special characters", () => {
    expect(escapeLatexText("a & b % c # d")).toBe("a \\& b \\% c \\# d");
  });
});

describe("document conversion", () => {
  const source = [
    "---",
    "title: Test Paper",
    "author: Ada Lovelace",
    "date: 2026-12-04",
    "---",
    "",
    "# Introduction",
    "",
    "Some **bold** prose with $x_1$ and a link [here](https://example.com).",
    "",
    "- first",
    "- second with $y$",
    "",
    "## Method",
    "",
    "$$",
    "\\int_0^1 x\\,dx",
    "$$",
    "",
    "\\begin{equation}",
    "E = mc^2",
    "\\end{equation}",
    "",
    "```python",
    "print('hi')",
    "```",
  ].join("\n");

  test("produces a complete document", () => {
    const tex = markdownToLatex(source, { documentClass: "article", title: "Fallback" });
    expect(tex).toContain("\\documentclass[11pt]{article}");
    expect(tex).toContain("\\title{Test Paper}");
    expect(tex).toContain("\\author{Ada Lovelace}");
    expect(tex).toContain("\\section{Introduction}");
    expect(tex).toContain("\\subsection{Method}");
    expect(tex).toContain("\\begin{itemize}");
    expect(tex).toContain("\\item second with $y$");
    expect(tex).toContain("\\begin{verbatim}");
    expect(tex).toContain("\\begin{equation}");
    expect(tex).toContain("\\end{document}");
  });

  test("maps every Markdown heading level to a LaTeX command", () => {
    const tex = markdownToLatex("###### Deep");
    expect(tex).toContain("\\subparagraph{Deep}");
  });

  test("uses the fallback title when frontmatter has none", () => {
    const tex = markdownToLatex("# Hi", { title: "Untitled.tex", documentClass: "article" });
    expect(tex).toContain("\\title{Untitled.tex}");
  });

  test("converts tables", () => {
    const tex = markdownToLatex(["| A | B |", "| --- | :---: |", "| 1 | 2 |"].join("\n"));
    expect(tex).toContain("\\begin{tabular}{lc}");
    expect(tex).toContain("A & B \\\\");
    expect(tex).toContain("1 & 2 \\\\");
  });

  const expectWrappedExample = (tex: string): void => {
    expect(tex).toContain("\\documentclass[11pt]{article}");
    expect(tex).toContain("\\documentclass[12pt]{report}");
    expect(tex.startsWith("% Generated by TeX Notes")).toBe(true);
  };

  test("passes a complete LaTeX document through unchanged", () => {
    const document = "\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}";
    expect(markdownToLatex(document).trim()).toBe(document);
  });

  test("wraps a fenced documentclass example instead of passing it through", () => {
    const example = "```latex\n\\documentclass[12pt]{report}\n\\begin{document}\nExample\n\\end{document}\n```";
    expectWrappedExample(markdownToLatex(example));
  });

  test("wraps a fenced example after a leading comment", () => {
    const example = "% example\n```latex\n\\documentclass[12pt]{report}\n\\begin{document}\nExample\n\\end{document}\n```";
    expectWrappedExample(markdownToLatex(example));
  });

  test("passes a complete document with leading comments and blank lines through unchanged", () => {
    const document = "\n% header comment\n\n\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}";
    expect(markdownToLatex(document).trim()).toBe(document.trim());
  });

  test("passes a complete document with pre-class options through unchanged", () => {
    const document = [
      "\\PassOptionsToClass{11pt}{article}",
      "\\PassOptionsToPackage{unicode}{hyperref}",
      "\\documentclass{article}",
      "\\begin{document}",
      "Hello",
      "\\end{document}",
    ].join("\n");
    expect(markdownToLatex(document).trim()).toBe(document);
  });

  test("passes a complete document with multi-line pre-class options through unchanged", () => {
    const document = [
      "\\PassOptionsToPackage{unicode,",
      "  mathspec}{hyperref}",
      "\\documentclass{article}",
      "\\begin{document}",
      "Hello",
      "\\end{document}",
    ].join("\n");
    expect(markdownToLatex(document).trim()).toBe(document);
  });

  test("passes a complete document after frontmatter through unchanged", () => {
    const document = "\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}";
    const source = `---\ntitle: Complete\n---\n\n${document}`;
    expect(markdownToLatex(source).trim()).toBe(document);
  });

  test("passes a BOM-prefixed complete document through unchanged", () => {
    const document = "\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}";
    expect(markdownToLatex(`\uFEFF${document}`).trim()).toBe(document);
  });

  test("wraps an indented documentclass example instead of passing it through", () => {
    const example = "    \\documentclass[12pt]{report}\n    \\begin{document}\n    Example\n    \\end{document}";
    expectWrappedExample(markdownToLatex(example));
  });

  test("does not double-escape raw LaTeX blocks", () => {
    const tex = markdownToLatex("\\begin{theorem}[Pythagoras]\n$a^2+b^2=c^2$\n\\end{theorem}");
    expect(tex).toContain("\\begin{theorem}[Pythagoras]");
    expect(tex).toContain("$a^2+b^2=c^2$");
  });

  test("converts § math inside theorem bodies", () => {
    const tex = markdownToLatex("\\begin{theorem}\nLet §x^2§.\n\\end{theorem}");
    expect(tex).toContain("Let $x^2$.");
    expect(tex).not.toContain("§x^2§");
  });

  test("keeps an abstract title valid for article", () => {
    const tex = markdownToLatex("\\begin{abstract}[Short]\nSummary.\n\\end{abstract}");
    expect(tex).toContain("\\begin{abstract}");
    expect(tex).toContain("\\begin{center}\\textit{Short}\\end{center}");
    expect(tex).not.toContain("\\begin{abstract}[Short]");
  });

  test("keeps a next-line abstract title valid for article", () => {
    const tex = markdownToLatex("\\begin{abstract}\n[Short]\nSummary.\n\\end{abstract}");
    expect(tex).toContain("\\begin{center}\\textit{Short}\\end{center}");
    expect(tex).not.toContain("\n[Short]\n");
  });

  test("puts a next-line theorem title on the begin line", () => {
    const tex = markdownToLatex("\\begin{theorem}\n[Pythagoras]\nBody\n\\end{theorem}");
    expect(tex).toContain("\\begin{theorem}[Pythagoras]");
    expect(tex).not.toContain("\n[Pythagoras]\n");
  });
});
