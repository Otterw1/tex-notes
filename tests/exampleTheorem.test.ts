import { expect, test } from "bun:test";
import { findTheoremBlocksWithLines } from "../src/render/environments";
import { markdownToLatex } from "../src/tex/convert";

const note = await Bun.file(`${import.meta.dir}/../examples/theorem-environments.tex.md`).text();
const tex = markdownToLatex(note);

const counted = findTheoremBlocksWithLines(note);
let number = 0;
const numbers = counted.map((block) => (block.counter ? (number += 1) : null));

test("the example note has the promised counter sequence", () => {
  expect(counted.map((block) => block.name)).toEqual([
    "abstract",
    "theorem",
    "proof",
    "definition",
    "theorem",
  ]);
  expect(numbers).toEqual([null, 1, null, 2, 3]);
});

test("the example note exports theorem, proof, definition and abstract", () => {
  expect(tex).toContain("\\begin{theorem}[Pythagoras]");
  expect(tex).toContain("\\begin{proof}[Proof of the theorem]");
  expect(tex).toContain("\\begin{definition}[Even number]");
  expect(tex).toContain("\\begin{abstract}");
  expect(tex).toContain("\\begin{center}\\textit{Summary}\\end{center}");
});

test("the example note exports its theorem-body equation and trailing text", () => {
  expect(tex).toContain("\\begin{equation}");
  expect(tex).toContain("\\end{theorem} This sentence follows the theorem on the same line.");
  expect(tex).toContain("The definition above and this theorem should be numbered 2 and 3");
});
