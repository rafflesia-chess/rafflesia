# rafflesia <img src="logo.svg" align="right" height="139" alt="rafflesia logo, a red flower with five spotted petals and a white chess knight in its cup, in front of green leaves" />

[![test](https://github.com/rafflesia-chess/rafflesia/actions/workflows/test.yml/badge.svg)](https://github.com/rafflesia-chess/rafflesia/actions/workflows/test.yml)

rafflesia is a chess engine written in JavaScript, with a neural network as its evaluation. The whole engine is one file of 158 KB, or 95 KB compressed, without dependencies or opening book. It runs in a browser, in Node and in any chess program that speaks UCI. You can play against it at [rafflesia-chess.github.io](https://rafflesia-chess.github.io/).

## Use on a web page

Copy `rafflesia.js` ([latest release](https://github.com/rafflesia-chess/rafflesia/releases/latest/download/rafflesia.js)) to your site and start it as a web worker, so the page stays responsive while it thinks:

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

The network has 768 inputs, one for each piece of a colour on a square, seen from the side to move and from the other side. These lead to 128 neurons for each side and one output, the evaluation. The weights of the first layer take a byte each, and all weights together 131 KB as text, on the fourth line of `rafflesia.js`. It learned the evaluations of Stockfish from 258.6 million quiet positions of the [Lichess evaluation database](https://database.lichess.org/).

## Strength

Version 0.7.0 played 192 games against Stockfish 18 at its strongest level, `UCI_Elo` 3190 (the single-threaded lite build of the npm package `stockfish`), from 96 balanced openings with both colours, at one second a move on a MacBook Pro with an M4 Pro. Of the 174 games that were not broken off, it won 14, drew 59 and lost 101, 25.0 %, a difference of −191 Elo (−235 to −152). This points to about 3000 on Stockfish's own scale, where version 0.4.0, without the network, was at about 2890. This is a rough figure, as Stockfish's levels are set for other time limits, and it cannot be compared with the ratings of human players.

The file with the network of version 0.6.0, which searches exactly as 0.7.0, played 240 games against Avalanche 1.2.0 of the [CCRL blitz list](https://computerchess.org.uk/ccrl/404/) (3016), with 60 seconds for the game and 0.5 more for each move. It won 133, drew 71 and lost 36, a difference of 149 Elo (111 to 190), where version 0.4.0 lost by 167. This points to about 3165 on that list. CCRL plays with 2 minutes and 1 second a move, and sets the time of other computers by the benchmark of Stockfish 10, by which the Mac is about twice as fast as CCRL's computer. It is no official rating.

Against version 0.5.2, the last without the network, at 0.4 seconds a move, the network won 289 games, drew 52 and lost 59, a difference of 228 Elo (193 to 266). Games between two versions of one engine exaggerate the difference.

## How it works

- The board has 128 squares (0x88), and positions are hashed with Zobrist keys of two 32 bit halves.
- The search is an iterative deepening alpha-beta search with principal variations, aspiration windows, a transposition table, null moves, late move reductions and pruning, futility pruning, razoring, check and singular extensions, and a search of captures at the end, which leaves out captures that lose material.
- Moves are ordered by captures first, then by how well they worked before, in general and as a reply to the move just played. The numbers of the search were tuned by playing games against slightly changed versions of itself.
- It stops early when most of the search went into the best move, since more time would rarely change it.
- The evaluation is the neural network. The sums of its hidden neurons change with each move by the weights of the pieces that moved, so a position costs only the last layer.

What it does not know yet: endgame tables.

## Development

```sh
npm install
npm test
```

The tests compare the move generator with the [known numbers of positions](https://www.chessprogramming.org/Perft_Results), and check mates, draws, time, broken input, the UCI protocol, the tuning of the search and the neural network against a slow reference.

Every change to the search or the network is played against the version before it. Copy the old `rafflesia.js` to `old.js`, change the engine, and run

```sh
npm run match -- "node uci.js" "node uci.js old.js" --ms 100 --games 4000 --gain 10 --jobs 4
```

Every opening is played with both colours. There are 500 of them, made by `tools/openings.js` from 24 well-known ones that the engine continues to the fifth move. With `--gain 10` the match ends as soon as it is clear whether the new version is 10 Elo stronger or not stronger at all, at the latest after the number of games given, and a change stays when it is stronger. The test behind it is [Wald's](https://www.chessprogramming.org/Sequential_Probability_Ratio_Test), and each of the two answers is wrong in about 5 % of matches. The difference in rating of a match that ended early is somewhat too large. Without `--gain` all games are played, and a change stays when the interval printed at the end is above 0. Any other UCI engine can take the place of the second command, with settings given as `--option UCI_Elo=2000`. With `--clock 120+1` both sides have a clock, here 120 seconds for the game and one more for each move, in place of a time for each move, and the losses on time of each engine are printed.

The numbers of the search are tuned by playing. Two versions of the engine with slightly changed numbers play an opening with both colours, all numbers move a little towards the winner, and after the last game they are written into `rafflesia.js`:

```sh
npm run spsa -- numbers.json --games 40000 --ms 100 --jobs 8
```

The method is called [SPSA](https://www.chessprogramming.org/SPSA). The file keeps the numbers reached, so a run that was stopped goes on with the same command.

The neural network is trained in two steps. The first reads the Lichess file of evaluations, 23 GB, and writes its quiet positions with Stockfish's scores to a file of 32 bytes a position, 8.3 GB. The second trains the network on them, with 128 neurons unless `--hidden` gives another number. After every pass that lowers the error on the positions it holds back, one in a hundred, it writes `new.js`, a copy of `rafflesia.js` with the new network, which a match then compares with `rafflesia.js`:

```sh
npm run net -- prepare lichess_db_eval.jsonl.zst positions.bin --jobs 13
npm run net -- train positions.bin --passes 10 --jobs 13
```

On 13 cores of an M4 Pro, the first step takes about 10 minutes and a pass of the second about 10 minutes with 128 neurons.

The page to play against the engine is in its own repository, [rafflesia-chess.github.io](https://github.com/rafflesia-chess/rafflesia-chess.github.io), and is built with the latest release.

## Credits

The neural network learned from the [Lichess evaluation database](https://database.lichess.org/), positions evaluated by Stockfish for Lichess and released under CC0. The random numbers behind the keys of positions come from [mulberry32](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c) by Tommy Ettinger. The name is that of the largest flower in the world.

MIT licence, see [LICENSE](LICENSE).

## AI usage disclosure

Generative AI was used in the development of this repository.

### Model and tool

Claude Opus 5.5 (Anthropic), in Claude Code 2.1

### Scope

The model was used on the code, tests and documentation, for code writing, refactoring, debugging, test writing, documentation drafting and code review. Some of this work was carried out in agentic mode: the model edited files and ran code under the author's direction.

### Human oversight

The author made all primary architectural and design decisions. Before including any AI-generated content, the author reviewed and validated it, and modified it where necessary. The author takes full responsibility for the accuracy, licensing and compliance of all content in this repository.
