# Agent notes

## Project overview

- This repository is the Winc port of [VSCodeExtensionInsertSequence](https://github.com/kuone314/VSCodeExtensionInsertSequence).
- The plugin lives in `plugins/insert-sequence` and is a Winc code plugin for Winc 0.4.0 and later.
- Entry point: `plugins/insert-sequence/src/main.ts`, bundled to `plugins/insert-sequence/insert-sequence.bundle.js` with `bun run build`.
- Root `README.md`, `CHANGELOG.md` and `LICENSE` are symlinks to the files in `plugins/insert-sequence`; edit the plugin files.

## Behavior

- The `insert-at-cursors` action is available from the editor toolbar and can be bound under **Settings → Shortcuts → Plugins**.
- Winc 0.4.0 does not list `main:` code-plugin actions in the command palette or context menus. Do not add menu entries for this action expecting them to appear there.
- Prompt once for a sequence expression and insert exactly one generated value at every editor cursor or selection, replacing selected ranges. Restore the resulting cursors after the edit.
- Do not add count-based generation, whole-document row insertion or line-range commands unless explicitly requested.

## Multi-cursor implementation

Winc 0.4.0 and later exposes all editor selections to code plugins. The plugin uses:

- `winc/showInput` — prompt for the sequence expression.
- `winc/getEditor` — read the document and all selections.
- `winc/applyEdit` — apply one edit per selection in a single undo step.
- `winc/setSelection` — restore collapsed cursor positions.
- `winc/notify` — report restoration failures.

Editor positions are one-based and columns count Unicode scalar values. Preserve LF and CRLF line endings. Do not guess cursor positions or treat a line-range selection as multiple cursors.

## Source layout

- `src/main.ts` — plugin entry; runs `runPlugin` with a `WincClient`.
- `src/app/run-plugin.ts` — message loop, settings updates and action dispatch.
- `src/actions/insert-at-cursors.ts` — prompt, sequence generation, edits and cursor restoration.
- `src/protocol/json-rpc.ts` — Content-Length framed reader/writer and `WincClient`.
- `src/editor/` — editor types, snapshot validation and cursor edit planning.
- `src/sequence/` — built-in sequence lists and sequence expression parsing.
- `test/` — Vitest tests; coverage is enforced at 100% for non-entry modules.

## Permissions and manifest

`plugins/insert-sequence/plugin.json` declares the Node.js process, workspace file, `edit` and `commands` permissions. Keep `"winc": ">=0.4.0"` while using the editor selection APIs.

## Development checks

Run before finishing changes:

```sh
bun run format:check
bun run lint:check
bun run typecheck
bun run test:coverage
bun run build
winc plugin check plugins/insert-sequence
```

`winc plugin pack plugins/insert-sequence` should include `plugin.json`, `README.md`, `CHANGELOG.md`, `LICENSE` and `insert-sequence.bundle.js`.

## Release

- Keep versions in `package.json` and `plugin.json` equal (`1.0.0`).
- Update `plugins/insert-sequence/CHANGELOG.md` for user-visible changes.
- Rebuild the bundle after source changes.
