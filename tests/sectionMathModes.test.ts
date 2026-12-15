import { expect, test } from "bun:test";
import { detectMode, findSnippetMatch, modeForExpansion } from "../src/snippets/matching";
import { createDefaultSnippets, newSnippet } from "../src/snippets/types";

const snippets = () => createDefaultSnippets();

function matchAt(text: string, expand: "auto" | "tab", custom = snippets()) {
  return findSnippetMatch(text, text.length, custom, expand);
}

function matchAtPosition(text: string, position: number, expand: "auto" | "tab", custom = snippets()) {
  return findSnippetMatch(text, position, custom, expand);
}

test("section-sign delimiters put shortcuts in math mode", () => {
  expect(detectMode("§x^2§", 3)).toBe("inline");
  expect(detectMode("§§\nx^2\n§§", 5)).toBe("block");
  expect(matchAt("§alpha ", "auto")?.snippet.trigger).toBe("alpha");
  expect(matchAt("§frac", "tab")?.snippet.trigger).toBe("frac");
});

test("the shared math environment list drives expansion modes", () => {
  expect(modeForExpansion("\\begin{alignat}{2}\nx &= 1\n\\end{alignat}")).toBe("text");
  expect(modeForExpansion("\\begin{flalign}\nx &= 1")).toBe("math");
  expect(modeForExpansion("\\begin{theorem}Statement\\end{theorem}")).toBe("text");
});

test("section-sign math blocks are text insertions", () => {
  expect(modeForExpansion("§x^2§")).toBe("text");
  expect(modeForExpansion("§§\nx^2\n§§")).toBe("text");
  expect(
    matchAt(
      "eqblock",
      "tab",
      [
        newSnippet({
          trigger: "eqblock",
          replacement: "§§\nx^2\n§§",
          mode: "text",
          expand: "tab",
        }),
      ]
    )?.snippet.trigger
  ).toBe("eqblock");
});

test("inline code does not leak a section sign into later text", () => {
  expect(detectMode("`§` then word", 13)).toBe("text");
  expect(detectMode("`$` then word", 13)).toBe("text");
});

test("a math shortcut does not fire inside section-sign code", () => {
  const fenced = "```\n§alpha \n```";
  expect(matchAtPosition(fenced, fenced.indexOf("§") + 6, "auto")).toBeNull();

  const inline = "`§alpha";
  expect(matchAt(inline, "auto")).toBeNull();
  expect(detectMode("``§x§``", 4)).toBe("code");
});
