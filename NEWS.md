# 0.2.0

First public version.

- The engine is one file, `rafflesia.js`, for a page, a web worker and Node, with `think()`, `evaluate()`, `perft()` and `clear()`.
- `uci.js` connects it to chess programs over the UCI protocol.
- `tools/match.js` plays a match between two UCI engines and gives the difference in rating.
- `tools/tune.js` tunes the evaluation on games the engine plays against itself.
