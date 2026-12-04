# 0.3.0

- Rafflesia is clearly stronger, for about 1 KB more. It searches faster, orders moves by what worked against the last move, looks deeper when only one move is good, and gives up hopeless positions early. The numbers of the search were tuned on games against itself.
- The evaluation knows pieces guarded or attacked by pawns, the distance of the kings to passed pawns, and squares a piece cannot safely go to.
- The time is kept from the first depth on, even in positions packed with queens.
- A repetition is seen after a pawn went two squares and could not be taken en passant.
- `uci.js` no longer sends lines of a search that was stopped once the next one has started.
- The tables of the evaluation are kept as text, which `tools/tune.js` writes, so the file is 2 KB smaller.
- `tools/tune.js` counts terms in full that occur many times in a position. They were cut off before.

# 0.2.0

First public version.

- The engine is one file, `rafflesia.js`, for a page, a web worker and Node, with `think()`, `evaluate()`, `perft()` and `clear()`.
- `uci.js` connects it to chess programs over the UCI protocol.
- `tools/match.js` plays a match between two UCI engines and gives the difference in rating.
- `tools/tune.js` tunes the evaluation on games the engine plays against itself.
