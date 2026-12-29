# Insert Sequence

A [Winc](https://winc.si/) code plugin for Winc 0.4.0 and later that inserts sequence values at every editor cursor or selected range. It follows the cursor-based workflow of [VSCodeExtensionInsertSequence](https://github.com/kuone314/VSCodeExtensionInsertSequence).

## Features

- **Number sequences:** Count up from a number, with optional zero padding.
- **Built-in sequences:** Alphabet, months, days, metasyntactic variables and dummy names.
- **Custom lists:** Inline lists separated by commas, colons or spaces, or reusable lists in settings.
- **Step and duplicate options:** Control the step and how many times each value repeats.
- **Cursor-based insertion:** Insert exactly one generated value at each cursor or selected range, with resulting cursors restored.

## Commands

| Command           | Description                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| `Insert Sequence` | Prompts for one pattern and inserts one generated value at each cursor, replacing each selected range. |

The **Insert Sequence** action is available from the editor toolbar and can be bound to a shortcut under **Settings → Shortcuts → Plugins**. Winc 0.4.0 does not list code-plugin actions in the command palette or context menus, so the toolbar button and shortcut are the ways to run it.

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

- Winc 0.4.0 or later
- Node.js on the `PATH`, declared through `requires` in `plugin.json`
- Approval for the plugin's Node.js process, workspace file, editor edit and editor command permissions

The workspace file permission lets the plugin read the active document text so it can calculate safe edits at each cursor.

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

In Winc, open **Settings → Plugins** and choose **Add Plugin → Load Development Plugin**, then select the `plugins/insert-sequence` folder inside the clone. Review and approve the requested Node.js process, workspace file, editor edit and editor command permissions.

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

Run **Insert Sequence** from the editor toolbar and enter a pattern such as `5`, `Monday`, or `r,g,b`. The same pattern is used to generate exactly one value per editor cursor or selection, in document order. Selected text is replaced, and each cursor remains after its inserted value. The number of document rows does not determine the number of values; place a cursor on each row where a value should be inserted.

## Settings

Open **Settings → Plugins → Insert Sequence** to change these settings:

| Setting                                  | Description                                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Custom sequences** (`customSequences`) | Extra sequence lists, one list per line with items separated by commas. Custom lists are matched before the built-in lists. |

Example custom sequences:

```text
red,green,blue
small,medium,large
```

## Shortcuts

After enabling the plugin, bind the **Insert Sequence** action under **Settings → Shortcuts → Plugins** in the plugin section, or click the **Insert Sequence** button on the editor toolbar.

## Platforms

macOS, Linux and Windows

## Credits

This plugin is a Winc port of [VSCodeExtensionInsertSequence](https://github.com/kuone314/VSCodeExtensionInsertSequence) by kuone314. The sequence expressions, options and built-in lists follow that extension.

## Support

- **Changelog:** [CHANGELOG.md](./CHANGELOG.md)
- **License:** [LICENSE](./LICENSE)

## Publishing

Keep this directory under `plugins/<directory>/` in the repository. The manifest declares the MIT license; the license text is in `LICENSE`.

## Development

The plugin is written in TypeScript and bundled into `insert-sequence.bundle.js` from `src/main.ts`.

### Prerequisites

- [Bun](https://bun.sh/) for development scripts
- Node.js on the `PATH` for running the plugin

### Commands

```sh
bun install
bun run test
bun run test:coverage
bun run typecheck
bun run lint:check
bun run format:check
bun run build
```

### Source layout

- `src/main.ts` — plugin entry and Winc message loop
- `src/app/run-plugin.ts` — message dispatch and action error handling
- `src/actions/insert-at-cursors.ts` — sequence prompt, edit planning and cursor restoration
- `src/protocol/json-rpc.ts` — Content-Length framed JSON-RPC client
- `src/editor/` — editor types, snapshot validation and cursor edit planning
- `src/sequence/` — built-in sequences and sequence expression parser
- `test/` — Vitest unit tests

### Releasing

1. Set the same version in `plugin.json` and `package.json`.
2. Update `CHANGELOG.md`.
3. Run the checks above and `bun run build`.
4. Run `winc plugin check plugins/insert-sequence`.
5. Run `winc plugin pack plugins/insert-sequence` to create the installable ZIP.
