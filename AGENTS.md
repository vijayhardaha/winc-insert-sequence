# Agent notes

## Project status

Development of this plugin is paused. The intended multi-cursor behavior is blocked because Winc currently passes only the primary selection to plugins; secondary cursor positions are unavailable.

Do not implement multi-cursor support by guessing cursor positions or treating a single line selection as equivalent to multiple cursors. Resume investigating this feature only when Winc exposes all cursor positions or a suitable API. Keep the README and changelog clear about this limitation and the paused status.

Existing single-cursor sequence generation and line-range behavior are separate features and should remain unchanged unless specifically requested.
