# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-25

### Added

- Insert Sequence command that generates sequences from numbers, alphabet, built-in named lists and inline lists.
- Step and duplicate options such as `s5`, `d2` and positional numbers in any order.
- Expand Selection command that replaces selected text with the generated sequence.
- Line Ends command that appends one generated value to each line in the selected range.
- Custom sequences setting for reusable comma separated lists.
- Winc plugin manifest, bundled runtime and documentation.

### Known limitations

- Multi-cursor insertion is not supported because Winc currently passes only the primary selection to plugins. Development is paused until Winc provides access to all cursor positions or a suitable API.
