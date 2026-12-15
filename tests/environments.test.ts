import { expect, test } from "bun:test";
import {
  findSoleTheoremBlock,
  findTheoremBlocks,
  findTheoremBlocksWithLines,
  MATH_ENVIRONMENT_NAMES,
  MATH_ENVIRONMENT_SOURCE,
  mathEnvironmentSource,
  planTheoremSection,
  THEOREM_ENVIRONMENTS,
} from "../src/render/environments";

test("owns every environment the snippet scanner recognizes", () => {
  for (const name of [
    "math",
    "displaymath",
    "equation",
    "equation*",
    "align",
    "align*",
    "alignat",
    "alignat*",
    "flalign",
    "flalign*",
    "gather",
    "gather*",
    "multline",
    "multline*",
    "eqnarray",
    "eqnarray*",
    "split",
    "cases",
  ]) {
    expect(MATH_ENVIRONMENT_NAMES.has(name)).toBe(true);
  }
});

test("converts math environments to forms MathJax renders inside display math", () => {
  expect(mathEnvironmentSource("\\begin{equation}\nx = 1\n\\end{equation}")).toBe("x = 1");
  expect(mathEnvironmentSource("\\begin{align}\nx &= 1\n\\end{align}")).toContain("\\begin{aligned}");
  expect(mathEnvironmentSource("\\begin{alignat}{2}\nx &= 1\n\\end{alignat}")).toContain("\\begin{alignedat}{2}");
  expect(mathEnvironmentSource("\\begin{flalign}\nx &= 1\n\\end{flalign}")).toContain("\\begin{aligned}");
  expect(mathEnvironmentSource("\\begin{split}\nx &= 1\n\\end{split}")).toContain("\\begin{aligned}");
  expect(mathEnvironmentSource("\\begin{cases}\nx = 1\n\\end{cases}")).toContain("\\begin{cases}");
});

test("parses theorem-like environments with optional titles", () => {
  const block = findSoleTheoremBlock("\\begin{theorem}[Pythagoras]\n$a^2 + b^2 = c^2$\n\\end{theorem}");
  expect(block).toMatchObject({
    name: "theorem",
    label: "Theorem",
    counter: true,
    title: "Pythagoras",
    body: "$a^2 + b^2 = c^2$",
  });
});

test("parses a title on the following line, as TeX skips that whitespace", () => {
  const block = findSoleTheoremBlock("\\begin{theorem}\n[Pythagoras]\n$a^2 + b^2 = c^2$\n\\end{theorem}");
  expect(block?.title).toBe("Pythagoras");
  expect(block?.body).toBe("$a^2 + b^2 = c^2$");
});

test("does not turn a bracketed paragraph after a blank line into a title", () => {
  const block = findSoleTheoremBlock("\\begin{theorem}\n\n[Note] body\n\\end{theorem}");
  expect(block?.title).toBe("");
  expect(block?.body).toBe("[Note] body");
});

test("parses every theorem-like environment with its label and counter", () => {
  for (const environment of THEOREM_ENVIRONMENTS) {
    const block = findSoleTheoremBlock(`\\begin{${environment.name}}Body\\end{${environment.name}}`);
    expect(block).toMatchObject({
      name: environment.name,
      label: environment.label,
      counter: environment.counter,
    });
  }
});

test("matches every registered math environment through the shared source", () => {
  const pattern = new RegExp(`^${MATH_ENVIRONMENT_SOURCE}$`);
  for (const name of MATH_ENVIRONMENT_NAMES) {
    const match = pattern.exec(`\\begin{${name}}\nbody\n\\end{${name}}`);
    expect(match?.[1]).toBe(name);
    expect(match?.[2]).toBe("\nbody\n");
  }
});

test("reports line spans and top-level section starts for theorem blocks", () => {
  const note = "Intro\n\n\\begin{proof}\nFirst paragraph.\n\nSecond paragraph.\n\\end{proof}\n\nAfter";
  const blocks = findTheoremBlocksWithLines(note);
  expect(blocks).toHaveLength(1);
  expect(blocks[0]).toMatchObject({
    name: "proof",
    startLine: 2,
    endLine: 6,
    topLevel: true,
  });
});

test("does not treat indented code as a top-level theorem", () => {
  const note = "    \\begin{theorem}One\\end{theorem}";
  const block = findTheoremBlocksWithLines(note)[0];
  expect(block.topLevel).toBe(false);
  expect(planTheoremSection(block, note, 0, 0, false).role).toBe("none");
});

test("marks only numbered theorem-like environments as counted", () => {
  const blocks = findTheoremBlocks(
    [
      "\\begin{theorem}One\\end{theorem}",
      "\\begin{proof}Two\\end{proof}",
      "\\begin{definition}Three\\end{definition}",
      "\\begin{abstract}Four\\end{abstract}",
    ].join("\n\n")
  );

  expect(blocks.map((block) => [block.name, block.counter])).toEqual([
    ["theorem", true],
    ["proof", false],
    ["definition", true],
    ["abstract", false],
  ]);
});

test("uses one counter family for theorem, lemma, corollary, definition and example", () => {
  for (const name of ["theorem", "lemma", "corollary", "definition", "example"]) {
    const block = findSoleTheoremBlock(`\\begin{${name}}Body\\end{${name}}`);
    expect(block?.counter).toBe(true);
  }
});

test("plans the sections of a multi-paragraph theorem", () => {
  const note = "Intro\n\n\\begin{proof}\nFirst paragraph.\n\nSecond paragraph.\n\\end{proof}\n\nAfter";
  const block = findTheoremBlocksWithLines(note)[0];

  expect(planTheoremSection(block, note, 2, 3, false)).toEqual({ role: "render", trailing: "" });
  expect(planTheoremSection(block, note, 5, 5, false)).toEqual({ role: "none", trailing: "" });
  expect(planTheoremSection(block, note, 5, 5, true)).toEqual({ role: "hide", trailing: "" });
  expect(planTheoremSection(block, note, 6, 6, true)).toEqual({ role: "hide", trailing: "" });
  expect(planTheoremSection(block, note, 8, 8, true)).toEqual({ role: "none", trailing: "" });
});

test("keeps text after the closing line and refuses non-section starts", () => {
  const note = "\\begin{proof}\nFirst\n\nSecond\n\\end{proof} Done.";
  const block = findTheoremBlocksWithLines(note)[0];
  expect(planTheoremSection(block, note, 0, 1, false)).toEqual({ role: "render", trailing: "" });
  expect(planTheoremSection(block, note, 4, 4, false)).toEqual({ role: "none", trailing: "" });
  expect(planTheoremSection(block, note, 4, 4, true)).toEqual({ role: "tail", trailing: "Done." });

  const afterHeading = "\\section{Intro}\n\\begin{theorem}One\\end{theorem}";
  const headingBlock = findTheoremBlocksWithLines(afterHeading)[0];
  expect(planTheoremSection(headingBlock, afterHeading, 0, 1, false).role).toBe("paragraph");
  expect(planTheoremSection(headingBlock, afterHeading, 1, 1, false).role).toBe("render");

  const headingWithTail = "\\section{Intro}\n\\begin{theorem}One\\end{theorem} Done.";
  const tailBlock = findTheoremBlocksWithLines(headingWithTail)[0];
  expect(planTheoremSection(tailBlock, headingWithTail, 0, 1, false)).toEqual({
    role: "paragraph",
    trailing: "Done.",
  });

  const afterText = "Before\n\n\\begin{theorem}One\\end{theorem}";
  const textBlock = findTheoremBlocksWithLines(afterText)[0];
  expect(planTheoremSection(textBlock, afterText, 0, 2, false).role).toBe("paragraph");
});

test("does not treat text around a block as a sole theorem", () => {
  expect(findSoleTheoremBlock("intro\n\\begin{theorem}One\\end{theorem}")).toBeNull();
  expect(findSoleTheoremBlock("\\begin{theorem}One\\end{theorem}\ntrailing")).toBeNull();
  expect(findSoleTheoremBlock("\\begin{theorem}One\\end{theorem}\n\\begin{theorem}Two\\end{theorem}")).toBeNull();
});
