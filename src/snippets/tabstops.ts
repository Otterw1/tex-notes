/**
 * Tabstop support shared by the snippet engine and the shortcut preview.
 *
 * Syntax follows the familiar LaTeX Suite / VS Code style:
 *   $0            cursor stop 0 (visited first, lowest number first)
 *   ${1:default}  stop 1, with "default" selected
 *   ${VISUAL}     the current selection (expanded before parsing)
 *   \$            a literal backslash-dollar, left untouched for LaTeX
 */

export interface RelativeTabstop {
  index: number;
  from: number;
  to: number;
  placeholder: string;
}

export interface ParsedReplacement {
  text: string;
  stops: RelativeTabstop[];
}

export function parseTabstops(input: string): ParsedReplacement {
  let output = "";
  const stops: RelativeTabstop[] = [];
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (char === "\\" && input[index + 1] === "$") {
      // Keep the LaTeX escape intact; it is not a tabstop.
      output += "\\$";
      index += 2;
      continue;
    }

    if (char === "$") {
      const rest = input.slice(index);

      const withDefault = /^\$\{(\d+):/.exec(rest);
      if (withDefault) {
        const contentStart = index + withDefault[0].length;
        let depth = 1;
        let cursor = contentStart;
        while (cursor < input.length && depth > 0) {
          if (input[cursor] === "{") depth += 1;
          else if (input[cursor] === "}") depth -= 1;
          cursor += 1;
        }

        if (depth === 0) {
          const placeholder = input.slice(contentStart, cursor - 1);
          const offset = output.length;
          stops.push({
            index: Number(withDefault[1]),
            from: offset,
            to: offset + placeholder.length,
            placeholder,
          });
          output += placeholder;
          index = cursor;
          continue;
        }
      }

      const emptyWithBraces = /^\$\{(\d+)\}/.exec(rest);
      if (emptyWithBraces) {
        const offset = output.length;
        stops.push({ index: Number(emptyWithBraces[1]), from: offset, to: offset, placeholder: "" });
        index += emptyWithBraces[0].length;
        continue;
      }

      const empty = /^\$(\d+)/.exec(rest);
      if (empty) {
        const offset = output.length;
        stops.push({ index: Number(empty[1]), from: offset, to: offset, placeholder: "" });
        index += empty[0].length;
        continue;
      }
    }

    output += char;
    index += 1;
  }

  stops.sort((a, b) => a.index - b.index || a.from - b.from);
  return { text: output, stops };
}

export interface ChangeMapper {
  mapPos(pos: number, assoc?: number): number;
}

/**
 * Keep tabstop ranges valid while the user types. A range grows when text is
 * inserted inside it (or replaces it) and stays at the insertion point when
 * the stop is empty and text is typed there.
 */
export function mapTabstops<T extends { from: number; to: number }>(stops: T[], changes: ChangeMapper): T[] {
  return stops
    .map((stop) => ({
      ...stop,
      from: changes.mapPos(stop.from, -1),
      to: changes.mapPos(stop.to, 1),
    }))
    .filter((stop) => stop.from <= stop.to);
}

/** Remove snippet syntax for a readable preview. */
export function stripSnippetSyntax(input: string): string {
  return parseTabstops(input.split("${VISUAL}").join("selected text")).text;
}

/** Human readable list of the cursor stops, used in the editor modal. */
export function describeTabstops(replacement: string): string {
  const { stops } = parseTabstops(replacement);
  if (!stops.length) return "No cursor stops — the caret lands at the end.";
  return stops
    .map((stop) => (stop.placeholder ? `${stop.index}: ${stop.placeholder}` : `${stop.index}: caret`))
    .join("  ·  ");
}
