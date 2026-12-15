/**
 * Shared parsing for LaTeX section commands. Both reading view and live
 * preview use these patterns so optional short titles and labels behave
 * identically in both modes.
 */
export const SECTION_PATTERN =
  /^[ \t]*\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?[ \t]*(?:\[[^\]]*\])?[ \t]*\{((?:[^{}]|\{[^{}]*\})*)\}[ \t]*(?:\\label[ \t]*\{[^{}]*\})?[ \t]*$/;

export const SECTION_OPEN =
  /^[ \t]*\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?[ \t]*(?:\[[^\]]*\])?[ \t]*\{/;

/**
 * Split the text after the last math child of a rich section paragraph. The
 * lazy title group stops at the section's closing brace, not at a brace in a
 * trailing \label{...}.
 */
export function sectionTitleTail(text: string): string | null {
  const match = /^([\s\S]*?)\}[ \t]*(?:\\label[ \t]*\{[^{}]*\})?[ \t]*$/.exec(text);
  return match ? match[1] : null;
}

export function headingLevel(command: string): number {
  switch (command) {
    case "part":
    case "chapter":
    case "section":
      return 1;
    case "subsection":
      return 2;
    case "subsubsection":
      return 3;
    case "paragraph":
      return 4;
    default:
      return 5;
  }
}
