# rafflesia <img src="logo.svg" align="right" height="139" alt="rafflesia logo, a red flower with five spotted petals and a white chess knight in the centre" />

[![test](https://github.com/mcanzi/rafflesia/actions/workflows/test.yml/badge.svg)](https://github.com/mcanzi/rafflesia/actions/workflows/test.yml)

rafflesia is a chess engine written in JavaScript. Its main goal is to play as well as it can in as few kilobytes as possible. The whole engine is one file of 26 KB, or 9 KB compressed, without dependencies, opening book or neural network. It runs in a browser, in Node and in any chess program that speaks UCI.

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
npm install github:mcanzi/rafflesia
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
| `depth` | the greatest depth |
| `moves` | the moves played since `fen`, such as `["e2e4", "e7e5"]`, so that repetitions and the fifty-move rule are seen |
| `tell` | a function called with the result of each depth |

`evaluate(fen)` gives the evaluation of a position without search, from the side to move. `perft(fen, depth)` counts the positions after a number of half moves. `clear()` empties the table of known positions, which is otherwise kept between calls.

## Use with chess programs

`uci.js` speaks the UCI protocol. In a program such as Cute Chess or En Croissant, add an engine with the command

```sh
node /path/to/rafflesia/uci.js
```

It understands `go` with `movetime`, `wtime`, `btime`, `winc`, `binc`, `movestogo`, `depth` and `infinite`. It does not ponder and has no options.

## Strength

Version 0.2.0 played 192 games against each of two levels of Stockfish 18 (the single-threaded lite build of the npm package `stockfish`), from 24 openings with both colours, at one second a move on a MacBook Pro with an M4 Pro:

| Stockfish's `UCI_Elo` | Wins | Draws | Losses | Score | Difference in Elo (95 % interval) |
|---|---|---|---|---|---|
| 2800 | 92 | 27 | 73 | 54.9 % | +34 (−11 to 81) |
| 3000 | 26 | 52 | 114 | 27.1 % | −172 (−220 to −130) |

Both matches point to about 2830 on Stockfish's own scale. This is a rough figure, as Stockfish's levels are set for other time limits. It cannot be compared with the ratings of human players or of lists such as CCRL.

## How it works

- The board has 128 squares (0x88), and positions are hashed with Zobrist keys of two 32 bit halves.
- The search is an iterative deepening alpha-beta search with principal variations, aspiration windows, a transposition table, null moves, late move reductions and pruning, futility pruning, check extensions and a search of captures at the end, which leaves out captures that lose material.
- It stops early when most of the search went into the best move, since more time would rarely change it.
- The evaluation has a table of values for every piece and square, and terms for mobility, pawns, rooks on open files, bishops and the safety of the king. The tables began as those of PeSTO, and all the numbers were then tuned on positions from games the engine played against itself.

What it does not know yet: endgame tables and more than one processor core.

## Development

```sh
npm install
npm test
```

The tests compare the move generator with the [known numbers of positions](https://www.chessprogramming.org/Perft_Results), and check mates, draws, broken input, the UCI protocol and the tuning.

Every change to the search or the evaluation is played against the version before it. Copy the old `rafflesia.js` to `old.js`, change the engine, and run

```sh
npm run match -- "node uci.js" "node uci.js old.js" --ms 100 --rounds 4 --jobs 4
```

Each round plays 24 openings with both colours. A change stays when the interval printed at the end is above 0. Any other UCI engine can take the place of the second command, with settings given as `--option UCI_Elo=2000`.

The numbers of the evaluation are tuned in two steps. The first plays games and writes their quiet positions with the results to a file, and the second fits the numbers to the results and writes them into `rafflesia.js`:

```sh
npm run tune -- play positions.txt --games 20000 --jobs 8
npm run tune -- fit positions.txt
```

## Credits

The tables of the evaluation started from [PeSTO](https://www.chessprogramming.org/PeSTO%27s_Evaluation_Function) by Ronald Friederich. The random numbers behind the keys of positions come from [mulberry32](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c) by Tommy Ettinger. The name is that of the largest flower in the world.

MIT licence, see [LICENSE](LICENSE).
