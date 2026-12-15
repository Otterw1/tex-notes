import { expect, test } from "bun:test";
import { headingLevel, sectionTitleTail, SECTION_OPEN, SECTION_PATTERN } from "../src/render/latexBlocks";

test("parses a plain section command", () => {
  const match = SECTION_PATTERN.exec("\\section{Introduction}");
  expect(match?.[1]).toBe("section");
  expect(match?.[2]).toBe("Introduction");
  expect(headingLevel("section")).toBe(1);
});

test("parses an optional short title and a label", () => {
  const match = SECTION_PATTERN.exec("\\section[Short]{Long title} \\label{sec:long}");
  expect(match?.[2]).toBe("Long title");
});

test("parses a starred subsection with nested braces", () => {
  const match = SECTION_PATTERN.exec("\\subsection*{A {nested} title}");
  expect(match?.[1]).toBe("subsection");
  expect(match?.[2]).toBe("A {nested} title");
  expect(headingLevel("subsection")).toBe(2);
});

test("SECTION_OPEN matches optional short titles", () => {
  expect(SECTION_OPEN.test("\\section[Short]{Long")).toBe(true);
  expect(SECTION_OPEN.test("\\section{Late")).toBe(true);
});

test("does not capture a trailing label as part of the title", () => {
  expect(sectionTitleTail("} \\label{sec:x}")).toBe("");
  expect(sectionTitleTail("more} \\label{sec:x}")).toBe("more");
  expect(sectionTitleTail("} trailing")).toBeNull();
});
