# Agent notes

## Multi-cursor implementation

Winc 0.4.0 and later exposes all editor selections to code plugins. Multi-cursor support is implemented through `winc/getEditor`, `winc/applyEdit` and `winc/setSelection`.

Do not guess cursor positions or treat a line-range selection as multiple cursors. Keep the manifest's minimum Winc version at 0.4.0 or later while using these APIs.

This plugin only inserts sequence values at the editor's actual cursor or selection positions. Prompt for the pattern once and insert exactly one value per position; do not add count-based generation, whole-document row insertion or line-range commands unless specifically requested.
