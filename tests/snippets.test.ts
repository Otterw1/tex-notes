import { describe, expect, test } from "bun:test";
import { detectMode, findSnippetMatch, modeForExpansion, resolveReplacement } from "../src/snippets/matching";
import { ChangeSet } from "@codemirror/state";
import { createDefaultSnippets, ensureUniqueSnippetIds, newSnippet } from "../src/snippets/types";
import { ensureUniqueTriggers, uniqueTrigger } from "../src/snippets/triggers";
import { mapTabstops, parseTabstops, stripSnippetSyntax } from "../src/snippets/tabstops";

const snippets = () => createDefaultSnippets();

function matchAt(text: string, triggerMode: "auto" | "tab", custom = snippets()) {
  return findSnippetMatch(text, text.length, custom, triggerMode);
}

describe("math detection", () => {
  test("detects text, inline and display math", () => {
    expect(detectMode("plain text", 10)).toBe("text");
    expect(detectMode("value $x + 1$ end", 9)).toBe("inline");
    expect(detectMode("$$\nx + 1\n$$", 5)).toBe("block");
    expect(detectMode("\\begin{equation}\nx+1\n\\end{equation}", 20)).toBe("env");
    expect(detectMode("\\(x + 1\\)", 4)).toBe("inline");
    expect(detectMode("\\[\nx + 1\n\\]", 5)).toBe("block");
  });

  test("ignores escaped dollars", () => {
    expect(detectMode("costs \\$5 and more", 16)).toBe("text");
  });

  test("detects section-sign inline and display math", () => {
    expect(detectMode("§x^2§", 3)).toBe("inline");
    expect(detectMode("§§\nx^2\n§§", 5)).toBe("block");
    expect(detectMode("text §x§ more", 6)).toBe("inline");
  });

  test("detects fenced code", () => {
    expect(detectMode("before\n```tikz\n\\draw (0,0);\n```\nafter", 30)).toBe("code");
    expect(detectMode("before\n```tikz\n\\draw (0,0);\n```\nafter", 40)).toBe("text");
  });
});

describe("shortcut matching", () => {
  test("auto snippet expands after a delimiter and preserves it", () => {
    const result = matchAt("$alpha ", "auto");
    expect(result?.snippet.trigger).toBe("alpha");
    expect(result?.from).toBe(1);
    expect(result?.to).toBe(6);
  });

  test("auto word snippet does not expand in the middle of a word", () => {
    expect(matchAt("$alphabet", "auto")).toBeNull();
    expect(matchAt("$notalpha ", "auto")).toBeNull();
  });

  test("does not expand after a backslash", () => {
    expect(matchAt("$\\alpha", "tab")).toBeNull();
  });

  test("math snippets do not fire outside math", () => {
    expect(matchAt("alpha ", "auto")).toBeNull();
    expect(matchAt("alpha", "tab")).toBeNull();
  });

  test("text sections expand with Tab in text mode", () => {
    const result = matchAt("\\section intro\nsec", "tab");
    expect(result?.snippet.trigger).toBe("sec");
    expect(result?.snippet.replacement).toContain("\\section{");
  });

  test("punctuation triggers expand immediately", () => {
    const result = matchAt("$x ->", "auto");
    expect(result?.snippet.replacement).toBe("\\to");
  });

  test("does not expand math shortcuts inside \\text{...}", () => {
    expect(matchAt("$\\text{alpha} ", "auto")).toBeNull();
  });

  test("guesses a mode from a selected expansion", () => {
    expect(modeForExpansion("\\section{Intro $x$}")).toBe("text");
    expect(modeForExpansion("$x^2$")).toBe("text");
    expect(modeForExpansion("$$x^2$$")).toBe("text");
    expect(modeForExpansion("\\[x^2\\]")).toBe("text");
    expect(modeForExpansion("\\begin{align}x\n\\end{align}")).toBe("text");
    expect(modeForExpansion("\\alpha")).toBe("any");
  });

  test("math shortcuts expand inside section-sign math", () => {
    expect(matchAt("§alpha ", "auto")?.snippet.trigger).toBe("alpha");
    expect(matchAt("§frac", "tab")?.snippet.trigger).toBe("frac");
  });

  test("a complete math block expands where it was created", () => {
    const snippet = newSnippet({
      trigger: "eqblock",
      replacement: "$$\nx^2\n$$",
      mode: "text",
      expand: "tab",
    });
    expect(matchAt("eqblock", "tab", [snippet])?.snippet.trigger).toBe("eqblock");
  });

  test("regex triggers support capture groups", () => {
    const regexSnippet = newSnippet({
      trigger: "([A-Za-z]+)ppp",
      replacement: "[[1]]_{1} + \\cdots + [[1]]_{${0:n}}",
      mode: "math",
      expand: "tab",
      regex: true,
    });
    const result = matchAt("$xppp", "tab", [regexSnippet]);
    expect(result?.groups?.[1]).toBe("x");
    expect(result && resolveReplacement(regexSnippet, result.groups)).toContain("x_{1}");
  });
});

describe("tabstops", () => {
  test("keeps an empty stop valid when text is typed into it", () => {
    const changes = ChangeSet.of({ from: 10, to: 10, insert: "x" }, 20);
    const [stop] = mapTabstops([{ from: 10, to: 10, index: 0, placeholder: "" }], changes);
    expect(stop.from).toBe(10);
    expect(stop.to).toBe(11);
  });

  test("keeps a selected placeholder valid when it is replaced", () => {
    const changes = ChangeSet.of({ from: 10, to: 13, insert: "new" }, 20);
    const [stop] = mapTabstops([{ from: 10, to: 13, index: 0, placeholder: "old" }], changes);
    expect(stop.from).toBe(10);
    expect(stop.to).toBe(13);
  });

  test("suggests a trigger that the starter library does not already use", () => {
    const snippets = createDefaultSnippets();
    const trigger = uniqueTrigger("sec", snippets);
    expect(trigger).not.toBe("sec");
    expect(trigger).toMatch(/^sec\d+$/);
  });

  test("renames imported triggers that collide with the library", () => {
    const imported = [newSnippet({ trigger: "sec", replacement: "\\section{Imported}" })];
    const [fixed] = ensureUniqueTriggers(imported, createDefaultSnippets());
    expect(fixed.trigger).not.toBe("sec");
  });

  test("assigns unique ids to imported duplicates", () => {
    const first = newSnippet({ trigger: "a", replacement: "\\alpha" });
    const second = { ...first };
    const [uniqueFirst, uniqueSecond] = ensureUniqueSnippetIds([first, second]);
    expect(uniqueFirst.id).not.toBe(uniqueSecond.id);
  });

  test("parses ordered stops and defaults", () => {
    const parsed = parseTabstops("\\frac{${1:a}}{${2:b}}$3");
    expect(parsed.text).toBe("\\frac{a}{b}");
    expect(parsed.stops.map((s) => s.index)).toEqual([1, 2, 3]);
    expect(parsed.stops[0].placeholder).toBe("a");
  });

  test("leaves LaTeX dollar escapes alone", () => {
    const parsed = parseTabstops("\\$5 and $0");
    expect(parsed.text).toBe("\\$5 and ");
    expect(parsed.stops).toHaveLength(1);
  });

  test("strips syntax for previews", () => {
    expect(stripSnippetSyntax("\\section{${0:Title}}\n\n$1")).toBe("\\section{Title}\n\n");
  });
});
