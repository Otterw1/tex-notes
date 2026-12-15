import { expect, test } from "bun:test";
import { findSectionMath, findSoleDisplayBlock, replaceSectionMath, sectionSourceAt } from "../src/sectionMath";

test("finds inline section-sign math", () => {
  const ranges = findSectionMath("before §x^2§ after");
  expect(ranges).toHaveLength(1);
  expect(ranges[0]).toMatchObject({ source: "x^2", display: false });
  expect("before §x^2§ after".slice(ranges[0].from, ranges[0].to)).toBe("§x^2§");
});

test("finds multiline display section-sign math", () => {
  const ranges = findSectionMath("§§\n\\begin{aligned}x &= 1 \\\\ y &= 2\\end{aligned}\n§§");
  expect(ranges).toHaveLength(1);
  expect(ranges[0].display).toBe(true);
  expect(ranges[0].source).toContain("\\begin{aligned}");
});

test("finds several inline ranges", () => {
  const ranges = findSectionMath("§a§ and §b§");
  expect(ranges.map((range) => range.source)).toEqual(["a", "b"]);
});

test("ignores escaped and unclosed section signs", () => {
  expect(findSectionMath("\\§not math§")).toHaveLength(0);
  expect(findSectionMath("§unclosed")).toHaveLength(0);
  expect(findSectionMath("plain text")).toHaveLength(0);
});

test("continues scanning after an unclosed display opener", () => {
  const ranges = findSectionMath("§§ unclosed\n§x§");
  expect(ranges.map((range) => range.source)).toEqual(["x"]);
});

test("does not close a display block at an escaped delimiter", () => {
  const ranges = findSectionMath("§§x \\§§ y §§");
  expect(ranges).toHaveLength(1);
  expect(ranges[0].source).toBe("x \\§§ y");
  expect(ranges[0].display).toBe(true);
});

test("closes inline math after an even backslash run", () => {
  const ranges = findSectionMath("§a\\\\§ b");
  expect(ranges).toHaveLength(1);
  expect(ranges[0].source).toBe("a\\\\");
});

test("keeps an escaped section sign inside inline math", () => {
  const ranges = findSectionMath("§a\\§b§");
  expect(ranges).toHaveLength(1);
  expect(ranges[0].source).toBe("a\\§b");
});

test("recognizes text that is only one display block", () => {
  expect(findSoleDisplayBlock("§§\nx = 1\n§§\n")?.source).toBe("x = 1");
  expect(findSoleDisplayBlock("  §§x§§  ")?.source).toBe("x");
  expect(findSoleDisplayBlock("intro\n§§x§§")).toBeNull();
  expect(findSoleDisplayBlock("§x§")).toBeNull();
  expect(findSoleDisplayBlock("§§a§§ and §§b§§")).toBeNull();
});

test("slices a section out of the whole-note text", () => {
  const note = "# Title\n\nintro\n\n§§\nx = 1\n§§\n\ntail";
  expect(sectionSourceAt(note, 4, 6)).toBe("§§\nx = 1\n§§");
  expect(findSoleDisplayBlock(sectionSourceAt(note, 4, 6))?.source).toBe("x = 1");
  expect(sectionSourceAt("# T\r\n\r\n§§\r\nx = 1\r\n§§\r\n", 2, 4).trim()).toBe("§§\nx = 1\n§§");
});

test("replaces display and inline ranges with custom output", () => {
  const output = replaceSectionMath("A §x§ B §§y§§ C", (range) =>
    range.display ? `[display:${range.source}]` : `[inline:${range.source}]`
  );
  expect(output).toBe("A [inline:x] B [display:y] C");
});
