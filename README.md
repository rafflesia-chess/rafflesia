# rafflesia <img src="logo.svg" align="right" height="139" alt="rafflesia logo, a red flower with five spotted petals and a white chess knight in its cup, in front of green leaves" />

[![test](https://github.com/rafflesia-chess/rafflesia/actions/workflows/test.yml/badge.svg)](https://github.com/rafflesia-chess/rafflesia/actions/workflows/test.yml)

rafflesia is a chess engine written in JavaScript. Its main goal is to play as well as it can in as few kilobytes as possible. The whole engine is one file of 31 KB, or 11 KB compressed, without dependencies, opening book or neural network. It runs in a browser, in Node and in any chess program that speaks UCI. You can play against it at [rafflesia-chess.github.io](https://rafflesia-chess.github.io/). A second file, `rafflesia-net.js`, is the same engine with a neural network in place of the evaluation: much stronger, and 161 KB large.

## Use on a web page

Copy `rafflesia.js` to your site and start it as a web worker, so the page stays responsive while it thinks:

```js
const engine = new Worker("rafflesia.js");
engine.onmessage = ({ data }) => console.log(data);
engine.postMessage({ fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", ms: 1000 });
```

The message takes the same settings as `think()` below, apart from `tell`. A position that cannot be read raises the worker's `error` event.

## Use with Node

Node 22 or later is needed.

```sh
npm install github:rafflesia-chess/rafflesia
```

```js
import { think } from "rafflesia";

think("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", { ms: 500 });
```

```js
{ mate: 1, line: ["a1a8"], depth: 1, nodes: 21 }
```

`think(fen, settings)` returns `null` when there is no legal move, and otherwise

| Field | Meaning |
|---|---|
| `line` | the best moves for both sides, up to eight, the first one to play |
| `cp` | the evaluation in hundredths of a pawn, positive when White is better |
| `mate` | in place of `cp`, the moves to mate, negative when Black mates |
| `depth` | the depth reached, in half moves |
| `nodes` | the number of positions searched |

The settings are all optional:

| Setting | Meaning |
|---|---|
| `ms` | the most time to think in milliseconds, 1000 if not given; a clear move is played sooner |
| `aim` | the time for a usual position, the same as `ms` if not given; with a smaller one, only a difficult move takes up to `ms` |
| `depth` | the greatest depth |
| `moves` | the moves played since `fen`, such as `["e2e4", "e7e5"]`, so that repetitions and the fifty-move rule are seen |
| `tell` | a function called with the result of each depth |

`evaluate(fen)` gives the evaluation of a position without search, from the side to move. `perft(fen, depth)` counts the positions after a number of half moves. `moves(fen)` lists the legal moves of a position, written as in `line`. `clear()` forgets the known positions and the moves that worked, which are otherwise kept between calls.

## Use with chess programs

`uci.js` speaks the UCI protocol. In a program such as Cute Chess or En Croissant, add an engine with the command

```sh
node /path/to/rafflesia/uci.js
```

It understands `go` with `movetime`, `wtime`, `btime`, `winc`, `binc`, `movestogo`, `depth` and `infinite`. With a clock, a move takes about a 22nd of the time left and the increment, up to three times as much when the best move is not clear, and never more than a third of the time left. The rule is `timeOf()` in `clock.js`, which a page can use for its own clocks. It does not ponder. Its one option, `Threads`, runs that many searches of the same position at once, which share the table of known positions; the default is one. Against one thread, at 40 ms a move, two threads won by 93 Elo and four by 200, and two threads still won by 105 at 400 ms. The page and the R package use one thread.

## Neural network

`rafflesia-net.js` comes with every release ([latest](https://github.com/rafflesia-chess/rafflesia/releases/latest/download/rafflesia-net.js)), and is built from `rafflesia.js` and the weights in `net.js` with

```sh
npm run net -- build
```

It is used as `rafflesia.js` is: as a web worker, in Node with `import "./rafflesia-net.js"`, which puts the same functions on `globalThis.rafflesia`, or in a chess program with the command `node /path/to/rafflesia/uci.js /path/to/rafflesia-net.js`. The network has 768 inputs, one for each piece of a colour on a square, seen from the side to move and from the other side. These lead to 128 neurons for each side and one output, the evaluation. The weights of the first layer take a byte each, and all weights together 131 KB as text. It learned the evaluations of Stockfish from 258.6 million quiet positions of the [Lichess evaluation database](https://database.lichess.org/). The engine searches about 30 % fewer positions a second with it.

Against version 0.5.2, at 0.4 seconds a move, it won 289 games, drew 52 and lost 59, a difference of 228 Elo (193 to 266). Against Avalanche 1.2.0 (CCRL blitz 3016), with 60 seconds for the game and 0.5 more for each move, it won 133 games, drew 71 and lost 36, a difference of 149 Elo (111 to 190), where version 0.4.0 lost by 167. This points to about 3165 on that list, measured as below, from one engine only.

## Strength

Version 0.4.0 played 192 games against each of two levels of Stockfish 18 (the single-threaded lite build of the npm package `stockfish`), from 96 balanced openings with both colours, at one second a move on a MacBook Pro with an M4 Pro:

| Stockfish's `UCI_Elo` | Wins | Draws | Losses | Score | Difference in Elo (95 % interval) |
|---|---|---|---|---|---|
| 2800 | 115 | 30 | 47 | 67.7 % | +129 (80 to 183) |
| 3000 | 35 | 44 | 113 | 29.7 % | −150 (−202 to −104) |

Together the matches point to about 2890 on Stockfish's own scale, where version 0.3.0 was at about 2870 and 0.2.0 at about 2830. This is a rough figure, as Stockfish's levels are set for other time limits, and it cannot be compared with the ratings of human players.

It also played 240 games against each of four engines of the [CCRL blitz list](https://computerchess.org.uk/ccrl/404/), with 60 seconds for the game and 0.5 more for each move:

| Engine (CCRL blitz) | Wins | Draws | Losses | Score | Difference in Elo (95 % interval) |
|---|---|---|---|---|---|
| Avalanche 1.2.0 (3016) | 34 | 65 | 141 | 27.7 % | −167 (−211 to −126) |
| Altair 3.0.0 (2999) | 27 | 79 | 134 | 27.7 % | −167 (−205 to −132) |
| Tcheran 6.0 (2962) | 54 | 78 | 108 | 38.8 % | −80 (−115 to −46) |
| Lynx 1.6.0 (2925) | 56 | 79 | 105 | 39.8 % | −72 (−107 to −39) |

These point to about 2850 on that list. CCRL plays with 2 minutes and 1 second a move, and sets the time of other computers by the benchmark of Stockfish 10, by which the Mac is about twice as fast as CCRL's computer. It is no official rating.

Against version 0.3.0 itself, at 0.4 seconds a move, version 0.4.0 won 369 games, drew 502 and lost 129, a difference of 85 Elo (70 to 100). Games between two versions of one engine exaggerate the difference.

## How it works

- The board has 128 squares (0x88), and positions are hashed with Zobrist keys of two 32 bit halves.
- The search is an iterative deepening alpha-beta search with principal variations, aspiration windows, a transposition table, null moves, late move reductions and pruning, futility pruning, razoring, check and singular extensions, and a search of captures at the end, which leaves out captures that lose material.
- Moves are ordered by captures first, then by how well they worked before, in general and as a reply to the move just played. The numbers of the search were tuned by playing games against slightly changed versions of itself.
- It stops early when most of the search went into the best move, since more time would rarely change it.
- The evaluation has a table of values for every piece and square, and terms for mobility, attacks on more valuable or unguarded pieces, pawns, pieces guarded or attacked by pawns, passed pawns and the kings near them, rooks on open files, bishops and the safety of the king. The tables began as those of PeSTO, and all the numbers were then tuned on positions from games the engine played against itself. What depends on the pawns alone is remembered, since they move seldom.

What it does not know yet: endgame tables.

## Development

```sh
npm install
npm test
```

The tests compare the move generator with the [known numbers of positions](https://www.chessprogramming.org/Perft_Results), and check mates, draws, time, broken input, the UCI protocol, both tunings and the neural network against a slow reference.

Every change to the search or the evaluation is played against the version before it. Copy the old `rafflesia.js` to `old.js`, change the engine, and run

```sh
npm run match -- "node uci.js" "node uci.js old.js" --ms 100 --games 4000 --gain 10 --jobs 4
```

Every opening is played with both colours. There are 500 of them, made by `tools/openings.js` from 24 well-known ones that the engine continues to the fifth move. With `--gain 10` the match ends as soon as it is clear whether the new version is 10 Elo stronger or not stronger at all, at the latest after the number of games given, and a change stays when it is stronger. The test behind it is [Wald's](https://www.chessprogramming.org/Sequential_Probability_Ratio_Test), and each of the two answers is wrong in about 5 % of matches. The difference in rating of a match that ended early is somewhat too large. Without `--gain` all games are played, and a change stays when the interval printed at the end is above 0. Any other UCI engine can take the place of the second command, with settings given as `--option UCI_Elo=2000`. With `--clock 120+1` both sides have a clock, here 120 seconds for the game and one more for each move, in place of a time for each move, and the losses on time of each engine are printed.

The numbers of the evaluation are tuned in two steps. The first plays games and writes their quiet positions with the results to a file, and the second fits the numbers to the results and writes them into `rafflesia.js`:

```sh
npm run tune -- play positions.txt --games 20000 --jobs 8
npm run tune -- fit positions.txt
```

The numbers of the search are tuned by playing. Two versions of the engine with slightly changed numbers play an opening with both colours, all numbers move a little towards the winner, and after the last game they are written into `rafflesia.js`:

```sh
npm run spsa -- numbers.json --games 40000 --ms 100 --jobs 8
```

The method is called [SPSA](https://www.chessprogramming.org/SPSA). The file keeps the numbers reached, so a run that was stopped goes on with the same command.

The neural network is trained in two steps. The first reads the Lichess file of evaluations, 23 GB, and writes its quiet positions with Stockfish's scores to a file of 32 bytes a position, 8.3 GB. The second trains the network on them, with 128 neurons unless `--hidden` gives another number, and writes its weights to `net.js` after every pass that lowers the error on the positions it holds back, one in a hundred:

```sh
npm run net -- prepare lichess_db_eval.jsonl.zst positions.bin --jobs 13
npm run net -- train positions.bin --passes 10 --jobs 13
```

On 13 cores of an M4 Pro, the first step takes about 10 minutes and a pass of the second about 10 minutes with 128 neurons.

The page to play against the engine is in its own repository, [rafflesia-chess.github.io](https://github.com/rafflesia-chess/rafflesia-chess.github.io), and is built with the latest release.

## Credits

The tables of the evaluation started from [PeSTO](https://www.chessprogramming.org/PeSTO%27s_Evaluation_Function) by Ronald Friederich. The neural network learned from the [Lichess evaluation database](https://database.lichess.org/), positions evaluated by Stockfish for Lichess and released under CC0. The random numbers behind the keys of positions come from [mulberry32](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c) by Tommy Ettinger. The engine was written with the help of Claude Opus 5.5. The name is that of the largest flower in the world.

MIT licence, see [LICENSE](LICENSE).
