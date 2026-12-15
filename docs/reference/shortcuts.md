# Shortcuts

A shortcut (called a `snippet` in the data format) is one trigger, one expansion and the rules that decide where and when the trigger fires. This page documents the data model, the matching algorithm, the cursor-stop syntax, the built-in library and the JSON exchange format.

For the task-oriented guide, see [Create and manage shortcuts](../how-to/create-and-manage-shortcuts.md).

## The shortcut model

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Stable identifier. Generated on creation; reassigned on import if it collides. |
| `trigger` | string | The typed text, or a regular expression when `regex` is true. Must be unique in the editor. |
| `replacement` | string | The expansion. Supports cursor stops, `${VISUAL}` and `[[n]]` groups. |
| `description` | string | Shown in the picker, settings list and status-bar hint. |
| `mode` | `"any"` \| `"math"` \| `"text"` | Where the shortcut may fire. |
| `expand` | `"auto"` \| `"tab"` | Whether it fires on a delimiter or waits for Tab. |
| `regex` | boolean | Treat `trigger` as a JavaScript regular expression. |
| `flags` | string? | Regex flags. Only `i`, `u` and `s` are kept. |
| `category` | string | Grouping label. Defaults to `My shortcuts` for new entries. |
| `enabled` | boolean | A disabled shortcut never fires and is hidden from the picker. |
| `priority` | number | Higher wins when several shortcuts match. Defaults to `0`. |

The settings file stores the array under `snippets`.

## Matching rules

### Which text is considered

Only the text from the start of the current line to the cursor is matched. A trigger cannot span a line break, and text after the cursor is irrelevant.

### Which shortcuts are eligible

1. The shortcut must be enabled.
2. Its `expand` must equal the current event: `tab` for Tab presses, `auto` for automatic expansion.
3. Its `mode` must allow the editor mode at the cursor.
4. Its trigger must match the text before the cursor.
5. The character immediately before the match must not be a backslash. For a literal trigger that starts with a letter or digit, it must also not be a letter or digit, so `in` does not fire inside `begin`.

Eligible shortcuts are sorted by `priority` (descending), then by trigger length (descending). The first match wins.

### Editor modes

TeX Notes scans the document to classify the cursor position:

| Mode | Meaning |
| --- | --- |
| `text` | Outside math and code |
| `inline` | Inside `$…$`, `§…§` or `\(…\)` |
| `block` | Inside `$$…$$`, `§§…§§` or `\[…\]` |
| `env` | Inside a recognised math environment |
| `code` | Inside a fenced code block or inline code |

`mode: "math"` allows `inline`, `block` and `env`. `mode: "text"` allows only `text`. `mode: "any"` allows both. No shortcut fires in `code`.

Inside `\text{…}`, `\mathrm{…}` and `\operatorname{…}` within a formula, the cursor is treated as text, so text shortcuts work there.

Inline code on the current line wins over math delimiters inside it. An unclosed backtick run is treated as code to the end of its line.

### Tab shortcuts

A Tab shortcut matches when the trigger text ends exactly at the cursor. The trigger is replaced, and the cursor stops in the expansion take over the Tab key.

If a cursor-stop session is already active, Tab moves to the next stop and never expands a shortcut. **Shift-Tab** moves back; at the first stop it does nothing. **Escape** ends the session. Editing text maps the stops; undo and redo end the session.

### Automatic shortcuts

Automatic expansion runs only when all of these hold:

- The change inserted exactly one character.
- The selection was and is empty.
- The change is not a paste, undo or redo, and not an IME composition in progress.

For a literal trigger made only of letters (`alpha`, `partial`), the character after the trigger must be a delimiter: anything except a letter, digit or backslash. The delimiter is kept, which is why `alpha ` becomes `\alpha ` rather than `\alphah`. This prevents expansions inside longer words.

A trigger containing punctuation (`->`, `<=`, `**`) expands as soon as its last character is typed.

A regex trigger is tried twice for automatic expansion: once ending at the cursor and once ending before the last typed delimiter. The delimiter is preserved when the second form matches.

### Status-bar hint

The hint uses Tab matching only. It appears when the editor has focus, the selection is empty, IME composition is not active, expansion is enabled for the current file, **Show Tab shortcuts in the status bar** is on, and a Tab shortcut matches. It reads `Tab → <trigger> · <description>`.

## Cursor stops

| Syntax | Meaning |
| --- | --- |
| `$0`, `$1`, `$2` | Empty cursor stops. The lowest index is visited first. |
| `${0}`, `${1}` | The same stops with braces, useful before a digit. |
| `${1:default}` | A stop whose text is `default`, selected so typing replaces it. Braces inside the default are balanced. |
| `${VISUAL}` | Replaced by the current selection when the shortcut is inserted from the palette. |
| `\$` | A literal LaTeX `\$`, not a stop. |
| `[[0]]` | The whole regex match, in a regex shortcut. |
| `[[1]]`, `[[2]]` | Regex capture groups. |

Resolution order is `[[n]]` first, then `${VISUAL}`, then tabstop parsing. Cursor stops are sorted by index, then by position; stops with the same index are all created, but navigation follows the sorted list.

If an expansion has no stops, the caret lands at the end of the inserted text.

## Built-in library

The starter library contains 137 shortcuts in nine categories. **Restore the starter library** reinstalls exactly this set and removes your custom shortcuts.

| Category | Count | What it covers |
| --- | --- | --- |
| Greek letters | 40 | Lowercase and uppercase Greek commands |
| Symbols | 39 | Arrows, relations, sets, number sets, accents |
| Math structures | 24 | Fractions, roots, delimiters, sums, integrals, derivatives |
| Math blocks | 4 | `$$` equation, aligned, cases and matrix blocks |
| Sections & structure | 11 | LaTeX sections, Markdown headings, list items, quotes |
| TikZ & figures | 4 | TikZ fence, commutative diagram, figure, table |
| Text commands | 5 | Bold, emphasis, italic, monospace, underline |
| References | 7 | Cite, ref, label, href, url, footnote, today |
| Environments | 3 | Theorem, proof, abstract |

The tables below list every built-in trigger. Expansions are visible and editable in **Settings → TeX Notes**; this list is about discovery, not about freezing the text.

### Greek letters

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `alpha` | Math | Auto | Greek letter \alpha |
| `beta` | Math | Auto | Greek letter \beta |
| `gamma` | Math | Auto | Greek letter \gamma |
| `delta` | Math | Auto | Greek letter \delta |
| `epsilon` | Math | Auto | Greek letter \epsilon |
| `varepsilon` | Math | Auto | Greek letter \varepsilon |
| `zeta` | Math | Auto | Greek letter \zeta |
| `eta` | Math | Auto | Greek letter \eta |
| `theta` | Math | Auto | Greek letter \theta |
| `vartheta` | Math | Auto | Greek letter \vartheta |
| `iota` | Math | Auto | Greek letter \iota |
| `kappa` | Math | Auto | Greek letter \kappa |
| `lambda` | Math | Auto | Greek letter \lambda |
| `mu` | Math | Auto | Greek letter \mu |
| `nu` | Math | Auto | Greek letter \nu |
| `xi` | Math | Auto | Greek letter \xi |
| `pi` | Math | Auto | Greek letter \pi |
| `varpi` | Math | Auto | Greek letter \varpi |
| `rho` | Math | Auto | Greek letter \rho |
| `varrho` | Math | Auto | Greek letter \varrho |
| `sigma` | Math | Auto | Greek letter \sigma |
| `varsigma` | Math | Auto | Greek letter \varsigma |
| `tau` | Math | Auto | Greek letter \tau |
| `upsilon` | Math | Auto | Greek letter \upsilon |
| `phi` | Math | Auto | Greek letter \phi |
| `varphi` | Math | Auto | Greek letter \varphi |
| `chi` | Math | Auto | Greek letter \chi |
| `psi` | Math | Auto | Greek letter \psi |
| `omega` | Math | Auto | Greek letter \omega |
| `Gamma` | Math | Auto | Greek letter \Gamma |
| `Delta` | Math | Auto | Greek letter \Delta |
| `Theta` | Math | Auto | Greek letter \Theta |
| `Lambda` | Math | Auto | Greek letter \Lambda |
| `Xi` | Math | Auto | Greek letter \Xi |
| `Pi` | Math | Auto | Greek letter \Pi |
| `Sigma` | Math | Auto | Greek letter \Sigma |
| `Upsilon` | Math | Auto | Greek letter \Upsilon |
| `Phi` | Math | Auto | Greek letter \Phi |
| `Psi` | Math | Auto | Greek letter \Psi |
| `Omega` | Math | Auto | Greek letter \Omega |

### Symbols

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `oo` | Math | Auto | Infinity |
| `->` | Math | Auto | Right arrow |
| `=>` | Math | Auto | Implies arrow |
| `<=` | Math | Auto | Less than or equal |
| `>=` | Math | Auto | Greater than or equal |
| `!=` | Math | Auto | Not equal |
| `~=` | Math | Auto | Approximately equal |
| `+-` | Math | Auto | Plus or minus |
| `-+` | Math | Auto | Minus or plus |
| `...` | Math | Auto | Ellipsis |
| `xx` | Math | Auto | Multiplication |
| `**` | Math | Auto | Dot product |
| `<<` | Math | Auto | Much less than |
| `>>` | Math | Auto | Much greater than |
| `nabl` | Math | Auto | Nabla |
| `partial` | Math | Tab | Partial derivative |
| `forall` | Math | Auto | For all |
| `exists` | Math | Auto | There exists |
| `in` | Math | Auto | Element of |
| `notin` | Math | Auto | Not an element of |
| `subset` | Math | Auto | Subset |
| `subseteq` | Math | Auto | Subset or equal |
| `supset` | Math | Auto | Superset |
| `cup` | Math | Auto | Union |
| `cap` | Math | Auto | Intersection |
| `empt` | Math | Auto | Empty set |
| `prop` | Math | Auto | Proportional to |
| `perp` | Math | Auto | Perpendicular |
| `ang` | Math | Auto | Angle |
| `deg` | Math | Auto | Degrees |
| `RR` | Math | Auto | Real numbers |
| `NN` | Math | Auto | Natural numbers |
| `ZZ` | Math | Auto | Integers |
| `QQ` | Math | Auto | Rational numbers |
| `CC` | Math | Auto | Complex numbers |
| `ell` | Math | Auto | Script ell |
| `hbar` | Math | Auto | Reduced Planck constant |
| `bra` | Math | Auto | Left angle bracket |
| `ket` | Math | Auto | Right angle bracket |

### Math structures

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `frac` | Math | Tab | Fraction |
| `dfrac` | Math | Tab | Display fraction |
| `sqrt` | Math | Tab | Square root |
| `root` | Math | Tab | Nth root |
| `abs` | Math | Tab | Absolute value |
| `norm` | Math | Tab | Norm |
| `floor` | Math | Tab | Floor |
| `ceil` | Math | Tab | Ceiling |
| `set` | Math | Tab | Set braces |
| `vec` | Math | Tab | Vector |
| `bar` | Math | Tab | Bar accent |
| `hat` | Math | Tab | Hat accent |
| `tilde` | Math | Tab | Tilde accent |
| `dot` | Math | Tab | Dot accent |
| `overline` | Math | Tab | Overline |
| `text` | Math | Tab | Text inside math |
| `sum` | Math | Tab | Sum |
| `prod` | Math | Tab | Product |
| `int` | Math | Tab | Integral |
| `iint` | Math | Tab | Double integral |
| `lim` | Math | Tab | Limit |
| `binom` | Math | Tab | Binomial coefficient |
| `dd` | Math | Tab | Derivative |
| `pd` | Math | Tab | Partial derivative fraction |

### Math blocks

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `eq` | Text | Tab | Display equation block |
| `align` | Text | Tab | Aligned equations block |
| `cases` | Text | Tab | Cases block |
| `mat` | Text | Tab | Matrix block |

### Sections & structure

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `sec` | Text | Tab | LaTeX section |
| `sub` | Text | Tab | LaTeX subsection |
| `subsub` | Text | Tab | LaTeX subsubsection |
| `par` | Text | Tab | LaTeX paragraph |
| `chap` | Text | Tab | LaTeX chapter (report/book) |
| `h1` | Text | Tab | Markdown heading 1 |
| `h2` | Text | Tab | Markdown heading 2 |
| `h3` | Text | Tab | Markdown heading 3 |
| `item` | Text | Tab | Bullet item |
| `enum` | Text | Tab | Numbered item |
| `quote` | Text | Tab | Block quote |

### TikZ & figures

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `tikz` | Text | Tab | TikZ picture rendered with local TeX |
| `cd` | Text | Tab | Commutative diagram |
| `figure` | Text | Tab | Figure with caption and label |
| `table` | Text | Tab | Table with caption |

### Text commands

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `bf` | Any | Tab | Bold text |
| `emph` | Any | Tab | Emphasized text |
| `it` | Any | Tab | Italic text |
| `tt` | Any | Tab | Monospace text |
| `ul` | Any | Tab | Underlined text |

### References

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `cite` | Any | Tab | Citation |
| `ref` | Any | Tab | Cross-reference |
| `label` | Any | Tab | Label |
| `href` | Any | Tab | Hyperlink |
| `url` | Any | Tab | URL |
| `foot` | Any | Tab | Footnote |
| `today` | Any | Tab | Today's date |

### Environments

| Trigger | Mode | Expands | Description |
| --- | --- | --- | --- |
| `theorem` | Text | Tab | Theorem environment |
| `proofenv` | Text | Tab | Proof environment |
| `abstract` | Text | Tab | Abstract environment |

## Import and export format

**Export** produces a JSON array of every shortcut, including ids and disabled entries:

```json
[
  {
    "id": "snip-example-1",
    "trigger": "vec",
    "replacement": "\\vec{$0}",
    "description": "Vector",
    "mode": "math",
    "expand": "tab",
    "regex": false,
    "category": "My shortcuts",
    "enabled": true,
    "priority": 0
  }
]
```

**Import** accepts that array, or an object with a `snippets` array:

```json
{ "snippets": [ { "trigger": "vec", "replacement": "\\vec{$0}" } ] }
```

Normalisation rules:

- `trigger` and `replacement` must be strings, and `trigger` must be non-empty. Entries that fail are dropped.
- Missing `mode` becomes `any`; missing or invalid `expand` becomes `tab`.
- Missing `regex` becomes `false`; only the boolean `true` enables it.
- Missing `description` becomes an empty string; missing `category` becomes `Imported`.
- Missing `enabled` becomes `true`; only the boolean `false` disables an entry.
- Missing or non-numeric `priority` becomes `0`.
- Missing ids are generated. Duplicate ids are reassigned.
- Imported trigger collisions are renamed by appending `2`, then `3`, and so on.

**Add to library** appends the normalised entries and keeps the current library. **Replace library** discards the current library first, after a confirmation that names both counts.

## Where shortcuts are stored

The library is part of the plugin's saved data, in the vault configuration folder — usually `.obsidian/plugins/tex-notes/data.json`. The file also stores every other setting, so do not edit it by hand unless Obsidian is closed. Use **Export** for a portable backup that contains only shortcuts.
