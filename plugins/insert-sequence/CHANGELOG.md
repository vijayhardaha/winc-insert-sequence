# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-29

### Added

- First release of the Winc code plugin for Winc 0.4.0 and later.
- `Insert Sequence` action on the editor toolbar or as a configurable shortcut, which prompts once for a sequence expression and inserts one value at every editor cursor or selected range.
- Multi-cursor insertion using Winc's editor APIs, with cursor positions restored after the edit.
- Sequence expressions for numbers with optional zero padding, alphabet, months, days, metasyntactic variables, dummy names and inline lists.
- Step and duplicate options such as `s5`, `d2` and positional numbers in any order.
- Custom sequence lists through the `customSequences` setting.
- Unicode-aware position handling and preservation of LF and CRLF line endings.

[1.0.0]: https://github.com/vijayhardaha/winc-insert-sequence/releases/tag/v1.0.0
