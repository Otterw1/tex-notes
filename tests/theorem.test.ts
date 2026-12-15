import { expect, mock, test } from "bun:test";

mock.module("obsidian", () => ({
  renderMath: () => ({}),
  finishRenderMath: () => {},
}));

const { splitTheoremBody } = await import("../src/render/theorem");

test("splits LaTeX text paragraphs at blank lines", () => {
  expect(splitTheoremBody("First paragraph.\n\nSecond paragraph.")).toEqual([
    "First paragraph.",
    "Second paragraph.",
  ]);
});

test("normalizes Windows line endings before splitting", () => {
  expect(splitTheoremBody("First\r\n\r\nSecond")).toEqual(["First", "Second"]);
});

test("does not split a blank line inside display dollar math", () => {
  expect(splitTheoremBody("Before\n\n$$a\n\nb$$\n\nAfter")).toEqual(["Before", "$$a\n\nb$$", "After"]);
});

test("does not split a blank line inside bracket math", () => {
  expect(splitTheoremBody("Before\n\n\\[a\n\nb\\]\n\nAfter")).toEqual(["Before", "\\[a\n\nb\\]", "After"]);
});

test("does not split a blank line inside section-sign math", () => {
  expect(splitTheoremBody("Before\n\n§§a\n\nb§§\n\nAfter")).toEqual(["Before", "§§a\n\nb§§", "After"]);
});
