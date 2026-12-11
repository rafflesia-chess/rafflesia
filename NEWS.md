# 0.7.0

- `rafflesia.js` is the engine with the neural network, and the only engine. It searches and plays exactly as `rafflesia-net.js` of 0.6.0, and is 158 KB, or 95 KB compressed. The engine without the network, its evaluation by hand and `tools/tune.js` are gone, and so is the file `rafflesia-net.js`.
- `evaluate()` gives the evaluation of the network. `weights` and `phases` are no longer part of `globalThis.rafflesia`.
- `tools/net.js train` writes `new.js`, a copy of `rafflesia.js` with the new network, which keeps the units of the engine's evaluation. `build` is gone.

# 0.6.0

- A second file, `rafflesia-net.js`, is the engine with a neural network in place of the evaluation. It is built from `rafflesia.js` and the weights in `net.js` with `npm run net -- build`, and is 161 KB. The network has 128 neurons for each side and learned Stockfish's evaluations from 258.6 million quiet positions of the Lichess evaluation database. Against 0.5.2 at 0.4 seconds a move it is 228 Elo stronger (193 to 266). Against Avalanche 1.2.0 it points to about 3165 on the CCRL blitz list, where 0.4.0 was at about 2850.
- `rafflesia.js` plays as 0.5.2. It grows by 1.7 KB, the code of the network, which it uses only when the weights are loaded first.
- `tools/net.js` prepares the Lichess file and trains the network (`npm run net`).
- `tools/tune.js` no longer counts a position before an en passant capture as quiet.

# 0.5.2

- The evaluation counts attacks by knights, bishops, rooks and queens on more valuable pieces or pieces no pawn guards, and all its numbers were fitted again. Against 0.5.1 at 40 ms a move, 0.5.2 is 29 Elo stronger (11 to 47). The file grows by 0.4 KB.

# 0.5.1

- `moves(fen)` lists the legal moves of a position, written as in the line of `think()`. The search and the evaluation are unchanged.

# 0.5.0

- `uci.js` has the option `Threads`, which runs that many searches of the same position at once, on as many processor cores. They share the table of known positions, and the first decides the move. Against one thread, at 40 ms a move, two threads are 93 Elo stronger and four 200 Elo; at 400 ms, two threads are 105 Elo stronger. One thread stays the default, and plays as before.
- `think()` has a new setting, `going`, asked now and then during the search, which stops it when false. `table()` puts the table of known positions on a buffer given to it, which several engines can share.

# 0.4.0

- Rafflesia is stronger: 85 Elo above 0.3.0 at 0.4 seconds a move, and about 2890 on Stockfish's scale. The numbers of the search were tuned again, at 100 ms a move, and the rule that skipped losing captures at low depth is gone, as it brought nothing.
- Rafflesia uses more of its clock: a larger share for each move, the whole increment, and up to three times the usual time when the best move is not clear. `think()` has a new setting for this, `aim`. The rule is in `clock.js` (`timeOf()`), so that a page with clocks can use it too.
- Rafflesia searches about a third more positions a second, for 2 KB more. It keeps track of the squares with a piece, remembers what it found out about the pawns, and stops going through the moves of a position once all that are left would be skipped.
- `tools/match.js` plays with real clocks (`--clock 120+1`), counts the losses on time of each engine, and goes on when an engine fails in a game.
- `tools/match.js` has 500 balanced openings in place of 24, made by `tools/openings.js`, and can end a match as soon as its result is clear (`--gain 10`). `--games` takes the place of `--rounds`, and the interval of the result is computed from the pairs of games with the same opening.
- `tools/spsa.js` tunes the numbers of the search by games between slightly changed versions of the engine.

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
