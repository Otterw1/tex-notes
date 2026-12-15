# Create and manage shortcuts

A shortcut is a short trigger plus the text it inserts. Use shortcuts for single commands (`alpha` → `\alpha`), templates (`frac` → `\frac{}{}`), whole blocks (`eq`) and complete sections (`sec`). This guide shows how to create, edit, share and troubleshoot them.

All shortcut changes are saved immediately to the plugin's data file. There is no Apply button.

## Create a shortcut from a selection

This is the fastest way to keep LaTeX you have already written.

1. In a Markdown note, select the text to reuse — a single command, an equation, a theorem block or a whole section.
2. Run **TeX Notes: Create LaTeX shortcut from selection**, or right-click the selection and choose the same item.
3. In the modal, check the suggested **Shortcut** and **Mode**:
   - A complete section, list, code fence or non-math environment is classified as **Text**. A complete math block, including its delimiters (`$x$`, `$$…$$`, `§x§`, `§§…§§`, `\(…\)`, `\[…\]` or a complete math environment), is also **Text**, so it can be inserted outside math.
   - Content with dollar math (`$…$` / `$$…$$`) or a math environment, but no complete block or structural wrapper, is classified as **Math**. For example, `a $x$ b` is Math.
   - Bare LaTeX such as `\alpha` or `x^2`, and content with `§…§` inside prose (for example `a §x§ b`), is classified as **Anywhere**. Everything else is **Anywhere** too.
   - The trigger is guessed for common structures (`sec`, `eq`, `figure`, `table`, `tikz`). A bare command such as `\alpha` leaves the trigger empty, so type one.
4. Add an optional description and category.
5. Choose **Create shortcut**. The selected text stays in the note and the shortcut joins the library.

If the trigger is already taken, the editor refuses to save and suggests a free name such as `sec2`.

## Create a shortcut by hand

1. Open **Settings → TeX Notes**.
2. Click **Add shortcut** above the shortcut list.
3. Fill in the fields:

   | Field | What to enter |
   | --- | --- |
   | Shortcut | The text you type. Keep it short: `sec`, `frac`, `eq`, `tikz`. |
   | Description | Shown in the palette, the settings list and the status-bar hint. |
   | Mode | **Anywhere**, **Math only** or **Text only**. |
   | Expand | **With Tab** waits for Tab. **Automatically** expands after a delimiter. |
   | Category | Groups the shortcut in the palette and settings. Defaults to `My shortcuts`. |
   | Expansion | The text inserted. This can be one command or an entire document skeleton. |

4. Watch the **Preview** panel as you type. It renders math and supported text commands.
5. Choose **Create shortcut**.

## Choose where and how it expands

Mode and expansion style are independent. The combination decides when a trigger fires.

| Setting | Meaning | Example |
| --- | --- | --- |
| **Math only**, **With Tab** | Fires inside math when you press Tab | `frac` + Tab → `\frac{}{}` |
| **Math only**, **Automatically** | Fires inside math after you type a delimiter | `alpha` + space → `\alpha ` |
| **Text only**, **With Tab** | Fires outside math when you press Tab | `sec` + Tab → a section |
| **Text only**, **Automatically** | Fires outside math after a delimiter | a custom `fig` trigger |
| **Anywhere** | Fires in both contexts | `bf` + Tab → `\textbf{}` |

Rules that apply to every shortcut:

- Shortcuts never fire inside fenced code blocks or inline code.
- A math shortcut also fires inside math environments such as `equation`, and inside `§…§` / `§§…§§`.
- Inside `\text{…}`, `\mathrm{…}` and `\operatorname{…}`, the editor treats the cursor as text, so text shortcuts work there even though the surrounding formula is math.
- **Automatically** shortcuts with a word trigger wait for a delimiter (space, punctuation or closing bracket) and keep the delimiter. This is why `alpha` does not fire in the middle of `alphabet`.
- **With Tab** shortcuts match the trigger text immediately before the cursor, with no delimiter needed.

The full matching rules are in [Shortcut reference](../reference/shortcuts.md#matching-rules).

## Add cursor stops

Cursor stops tell the editor where the caret should go after insertion. Use `$0`, `$1` and `${1:default}` for empty or selected stops, `${VISUAL}` to insert the current selection, `\$` for a literal dollar, and `[[1]]` for a regex capture group.

Tab moves forward, **Shift-Tab** moves back, and **Escape** ends the shortcut. The [shortcut reference](../reference/shortcuts.md#cursor-stops) has the full syntax and resolution order. While a Tab shortcut matches the text before the cursor, the status bar shows a `Tab → …` hint on desktop.

A wrapper shortcut that uses `${VISUAL}`:

```json
{
  "trigger": "boxed",
  "replacement": "\\boxed{${VISUAL}}",
  "description": "Box the selection",
  "mode": "math",
  "expand": "tab"
}
```

To use it, select a formula, open the shortcut palette and choose **Box the selection**. `${VISUAL}` is filled from the selection and the selected formula is replaced. Typing the trigger only expands the trigger itself; it has no selection to insert.

## Use a regular expression trigger

Regex triggers match patterns rather than fixed text. Capture groups are available in the expansion as `[[1]]`, `[[2]]` and so on; `[[0]]` is the whole match.

1. Create or edit a shortcut.
2. Open **Advanced: regular expressions**.
3. Turn on **Regex trigger** and enter a pattern without anchors. TeX Notes anchors it to the end of the text before the cursor.
4. Set optional flags. Only `i`, `u` and `s` are kept; other letters are ignored.
5. Use `[[1]]` in the expansion for the first capture group.
6. Raise **Priority** if two shortcuts can match the same text. Higher priority wins; among equal priorities, the longer trigger wins.

Example, from the project README:

```json
{
  "trigger": "([A-Za-z]+)ppp",
  "replacement": "[[1]]_{1} + \\cdots + [[1]]_{${0:n}}",
  "mode": "math",
  "expand": "tab",
  "regex": true
}
```

Typing `xppp` and pressing Tab produces `x_{1} + \cdots + x_{n}` with `n` selected.

## Manage duplicates

- The editor rejects an exact duplicate trigger, even if the two shortcuts use different modes.
- Importing renames collisions by appending `2`, then `3`, and so on.
- Two overlapping but different triggers are allowed. Resolve them with **Priority** and trigger length.
- To rename, edit the shortcut, enter a free trigger and save.

## Back up and share

**Settings → TeX Notes → Export** copies the whole library as JSON. **Import** accepts that array, or an object with a `snippets` array.

- **Add to library** appends the imported shortcuts and keeps your current ones. Duplicate triggers are renamed.
- **Replace library** removes your current shortcuts and imports the file instead. A confirmation step lists both counts.

Back up before experimenting with a large import. The JSON format is documented in [Shortcut reference](../reference/shortcuts.md#import-and-export-format).

## Enable, disable and delete

- The toggle on each row in settings enables or disables a shortcut without deleting it.
- The pencil button edits it; the trash button deletes it after confirmation.
- **Restore the starter library** replaces all current shortcuts with the 137 built-ins. This is destructive: custom shortcuts are removed, so export first if you want to keep them.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Tab does nothing | Shortcut is disabled, expansion is off, or the note is excluded | Enable the shortcut and **Enable shortcut expansion**; check **Only expand inside .tex.md notes** |
| Tab inserts a tab or moves focus | Another plugin also binds Tab | Disable expansion in one of the plugins |
| Auto shortcut does not fire | A word trigger needs a delimiter, or the mode is wrong | Type a space after the trigger; check **Mode** |
| Shortcut fires in prose but not in math | It is set to **Text only** | Change the mode to **Math only** or **Anywhere** |
| Shortcut fires inside a formula's text but not around it | The cursor is inside `\text{…}` | Move the cursor outside the command |
| Nothing fires inside a code block | Code is excluded by design | Use the shortcut outside the fence |
| Trigger is rejected as a duplicate | Triggers must be unique | Accept the suggested suffix or rename the shortcut |
| Import says no valid shortcuts | Entries need string `trigger` and `replacement` fields | Check the JSON shape in [Shortcut reference](../reference/shortcuts.md#import-and-export-format) |
| Picker says there are no enabled shortcuts | The library is empty or everything is off | Add a shortcut or restore the starter library |
| `${VISUAL}` is empty | The shortcut was typed instead of inserted from the palette | Select text, then insert from the palette |

If a trigger matches but inserts the wrong shortcut, two shortcuts overlap. Open the settings list, compare their priorities and trigger lengths, and raise or lower **Priority** as needed.
