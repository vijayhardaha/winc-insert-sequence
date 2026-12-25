# Insert Sequence

A declarative [Winc](https://winc.si/) plugin that inserts and expands text sequences such as numbers, alphabet, months, days and custom lists. Built using the [VSCodeExtensionInsertSequence](https://github.com/kuone314/VSCodeExtensionInsertSequence) extension as a reference.

## Project status

Development is paused while waiting for a way to access all editor cursor positions from Winc plugins. Winc currently passes only the primary selection, so the plugin cannot insert a sequence at multiple cursors like the VS Code reference extension. Work on multi-cursor support can resume when Winc exposes the additional cursor positions or a suitable API.

## Features

- **Number sequences:** Count up from a number, with optional zero padding.
- **Built-in sequences:** Alphabet, months, days, metasyntactic variables and dummy names.
- **Custom lists:** Inline lists separated by commas, colons or spaces, or reusable lists in settings.
- **Step and duplicate options:** Control the step and how many times each value repeats.
- **Insert or replace:** Insert generated lines at the cursor, or expand the selected expression in place.
- **Line ends:** Append one value to the end of every line in a selected range.

## Commands

| Command                             | Description                                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| `Insert Sequence`                   | Asks for a sequence expression and count, then inserts the generated lines at the cursor. |
| `Insert Sequence: Expand Selection` | Uses the selected text as the sequence expression and replaces the selection with output. |
| `Insert Sequence at Line Ends`      | Appends one generated value to the end of every line in the selected range.               |

The commands are available in the command palette and in the editor and selection context menus.

## Sequence expressions

| Expression  | Output                                                |
| ----------- | ----------------------------------------------------- |
| `5`         | `5`, `6`, `7`, …                                      |
| `05`        | `05`, `06`, `07`, …                                   |
| `x`         | `x`, `y`, `z`, …                                      |
| `June`      | `June`, `July`, `August`, …                           |
| `r,g,b`     | `r`, `g`, `b`, `r`, `g`, …                            |
| `5,s5`      | `5`, `10`, `15`, …                                    |
| `Monday d2` | `Monday`, `Monday`, `Tuesday`, `Tuesday`, `Wednesday` |
| `3,d2,s5`   | `3`, `3`, `8`, `8`, `13`                              |

Items of an inline list can be separated by a comma, a colon or a space.

Options are tokens after the start value:

- `s<N>` sets the step, for example `s5` adds 5 each time.
- `d<N>` sets the duplicate count, for example `d2` repeats each value twice.
- Plain numbers are assigned to step and then duplicate, so `3,5,2` is the same as `3,s5,d2`.

Named sequences are matched by prefix, case sensitively. The built-in lists are:

- `a`–`z` and `A`–`Z`
- Sunday through Saturday, full and abbreviated, title case and lowercase
- January through December, full and abbreviated, title case and lowercase
- `foo, bar, baz, qux, quux, corge, grault, garply, waldo, fred, plugh, xyzzy, thud`
- `hoge, fuga, piyo, hogera, hogehoge`
- `Alice, Bob, Carol, Dave, Ellen, Frank` and their lowercase forms

## Requirements

- Winc 0.3.1030 or later
- Node.js on the `PATH`, declared through `requires` in `plugin.json`

### Installing Node.js

- **macOS:** `brew install node`
- **Linux:** install Node.js from your distribution package manager or a version manager such as nvm
- **Windows:** install from the Node.js download page or with `winget install OpenJS.NodeJS`

## Installation

Repository: [https://github.com/vijayhardaha/winc-insert-sequence](https://github.com/vijayhardaha/winc-insert-sequence)

### From a Git clone

```sh
git clone https://github.com/vijayhardaha/winc-insert-sequence.git
```

In Winc, open **Settings → Plugins** and choose **Add Plugin → Load Development Plugin**, then select the `plugins/insert-sequence` folder inside the clone. When prompted, approve the `node` process permission.

### From a Git URL

In Winc, open **Settings → Plugins** and choose **Add Plugin → Install from Git URL**, then enter:

```text
https://github.com/vijayhardaha/winc-insert-sequence
```

When Winc asks which plugin to install, choose **Insert Sequence**.

### From a ZIP archive

To create an installable archive instead, run:

```sh
winc plugin pack plugins/insert-sequence
```

Then install the generated ZIP with **Add Plugin → Choose ZIP Archive**.

## Usage

Run **Insert Sequence** from the command palette or editor context menu, enter a sequence expression such as `5` or `Monday d2`, and set how many values to generate. The generated values are inserted at the cursor as separate lines.

To expand text that is already in the editor, select it, run **Insert Sequence: Expand Selection**, and set the count. The selection is replaced with the generated lines.

To put a sequence at the end of several lines, select the lines and run **Insert Sequence at Line Ends**. It generates one value per selected line. This operates on a single selected range; it does not support independent multi-cursor positions.

## Settings

Open **Settings → Plugins → Insert Sequence** to change these settings:

| Setting                                  | Description                                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Default count** (`defaultCount`)       | How many values are generated when the count field is first shown. Defaults to `5`.                                         |
| **Custom sequences** (`customSequences`) | Extra sequence lists, one list per line with items separated by commas. Custom lists are matched before the built-in lists. |

Example custom sequences:

```text
red,green,blue
small,medium,large
```

## Shortcuts

After enabling the plugin, bind the commands under **Settings → Shortcuts** in the plugin section.

## Platforms

macOS, Linux and Windows

## Credits

This plugin is a Winc port of [VSCodeExtensionInsertSequence](https://github.com/kuone314/VSCodeExtensionInsertSequence) by kuone314. The sequence expressions, options and built-in lists follow that extension.

## Support

- **Changelog:** [CHANGELOG.md](./CHANGELOG.md)
- **License:** [LICENSE](./LICENSE)

## Publishing

Keep this directory under `plugins/<directory>/` in the repository. The manifest declares the MIT license; the license text is in `LICENSE`.

Run `bun run build` before packing to rebuild `insert-sequence.bundle.js` from `src/main.ts`.
