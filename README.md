# Cubeology

Cubeology is a free, open-source workbench for the 3x3 puzzle cube, with the 2x2, 4x4, and 5x5 alongside it. Watch the computer
scramble a cube and solve it, one explained step at a time; turn a 3D cube with buttons, keys, or notation; paint in the cube in your hands and
find out whether it can be solved; learn the algorithms and the methods that use them, blindfolded solving included; and
see the permutations that make it all work.

**Use it in your browser: <https://normansrule.github.io/cubeology/>**

Everything runs on your own computer. The page loads only its own files and sends nothing anywhere: a link you copy
holds the whole solve in the link itself, and reading aloud uses only voices stored on your device. It keeps nothing
either, unless you turn on practice history, which stays on your device until you delete it.

**Who it is for.** The name means "the study of the cube," and the app serves three kinds of people: beginners learning
their first solve, cubers drilling the algorithms they use, and students and teachers who want to see real mathematics
(permutations, cycles, parity, and the group of all cube positions) in something they can hold. Every algorithm and
every number it shows is checked by its own code first.

## What it does

- **Watch.** The home screen. Press once and the computer scrambles a cube and solves it: layer by layer, the speedcuber
  way (CFOP: cross, first two layers, orientation, permutation), or by the shortest solution it can find. Each step
  lights up the piece it is about and says why its moves work, and each move says what it does to that piece. Every move is a tile on a strip you can drag to any
  moment; play, pause, step, and change the speed with buttons or keys; and take the same scramble over yourself.
  Turn the cube yourself in the middle of a solve and the computer carries on from wherever you leave it. Copy a link to
  any moment, or have every step read aloud by a voice stored on your device.
- **Race three ways.** One scramble, solved layer by layer, by the speedcuber way, and by the shortest solution found, one
  turn each at a time, with three tracks drawn to one scale.
- **Follow along.** For the real cube in your hands: one huge turn at a time, and a tap anywhere for the next. It stops
  now and then to ask if your cube looks the same. If it does not, paint what you have, and Cubeology tries every single
  wrong turn you could have made and names the one that fits.
- **Solve doctor.** Paste a scramble and your solve, or bring your last one, and see how many turns each stage took beside
  the fewest Cubeology knows from that position. Its stages are checked against solves other people published.
- **Train.** For a first solve, **Your next move**: solve a whole cube yourself and ask for as much help as you want,
  first which piece, then where it goes, then the turn. Any turns that work count. For getting faster: a **case drill**
  over all 78 last-layer cases, on the screen or on your own cube; **name the case** from one side; a **cross trainer**
  that sets a cross of 3 to 8 turns and then shows the shortest there is; **look ahead**, which asks where one piece went
  while the cube turned; and a **competition round** of five, with inspection, penalties, and the average worked out by
  the World Cube Association's rules, or today's scramble, the same for everyone. The trainer's algorithms are here too.
- **The cube.** A 3D cube you can drag around and turn with the move buttons, the keyboard (U R F D L B, with Shift
  for the other direction; M E S for slices; X Y Z to turn the whole cube), or typed notation, including repeats
  `(R U)3`, commutators `[R, U]`, and conjugates `[F: R U R']`. A timer starts with your first turn after a scramble.
- **Scramble and solve.** Scrambles are random-state: a random position a real cube can reach, solved, and the solution
  reversed. Solve three ways, each played back one move at a time: the shortest solution Cubeology's two-phase solver
  finds, a beginner's layer-by-layer solve, or a CFOP solve with corner-and-edge pairs, each step explained.
- **Enter your cube.** Paint the 54 stickers, then check them. Cubeology says whether a real cube can reach that pattern
  and, if not, which rule it breaks (a twisted corner, a flipped edge, two swapped pieces, a piece that cannot exist)
  in plain words. Then solve it on screen.
- **Algorithms.** All 21 PLL cases, all 57 OLL cases, and the 29 algorithms of the trainer Cubeology grew from. Each
  one shows its case from above and plays on the cube. When the cube on screen reaches a last-layer case, Cubeology
  names it.
- **Methods.** Beginner layer by layer, CFOP, Roux, and ZZ, in plain prose with only engine-checked algorithms, and
  blindfolded solving: the Speffz letters, Old Pochmann (edges and corners by swaps with the T-perm and the Y-perm,
  with parity), and M2 for the edges. **Trace my cube** reads the cube on screen and writes out the letters to memorize
  and every move that follows from them, then plays those moves on the cube.
- **Other sizes.** A 2x2, 4x4, and 5x5 to turn (face turns, wide turns like `Rw` and `3Rw`, inner slices like `2R`, and
  rotations) and scramble, with guides: the 2x2's beginner method and Ortega (OLL, then PBL); and reduction for the 4x4
  and 5x5 (centers, edge pairing, then a 3x3), with the 4x4's OLL and PLL parity algorithms. Every algorithm can be set
  up on the cube and played.
- **Permutations.** The math lesson in `docs/lessons/permutations.md`, made interactive: cycle arrows for any
  sequence, an order counter that repeats a sequence until the cube comes home, parity and impossible cubes,
  commutators, counting, perfect shuffles, gift exchanges, the 15 puzzle, and ISBN check digits.
- **Lessons.** How many ways the corners can sit, how many positions the cube has, why a cube put back together at random
  is solvable one time in 12, and why some positions need at least 18 turns. Each is worked out a line at a time beside
  a cube that shows it. Your own device computes every number twice, by two routes, and a line gets its tick only when
  both agree. Play, step, or drag through them, or print them.
- **Cheat sheets.** Printable pages made from the same checked algorithms: beginner, two-look last layer, PLL, OLL, the
  2x2, 4x4 parity, and blindfolded letters and setups.

Sound is off unless you turn it on. The page follows your system's light or dark setting until you choose the other with
the button at the top. When your system asks for reduced motion, one picture fades into the next instead of turning. A
shape can be shown on each color for anyone who finds the colors hard to tell apart.

## Downloads

The desktop app is one small program, `cubeology`, that serves the whole app to your own browser. Download it from the
[releases page](https://github.com/Normansrule/cubeology/releases):

| System | File |
|---|---|
| Mac with Apple silicon | `cubeology-macos-arm64.tar.gz` |
| Mac with an Intel processor | `cubeology-macos-x86_64.tar.gz` |
| Linux on x86_64 | `cubeology-linux-x86_64.tar.gz` |
| Windows on x86_64 | `cubeology-windows-x86_64.zip` |

Each release lists `SHA256SUMS`. To check a download, compare its line there with the output of
`shasum -a 256 FILE` (Mac), `sha256sum FILE` (Linux), or `Get-FileHash FILE` (Windows PowerShell).

Unpack it and run `cubeology serve`. It opens your browser at `http://127.0.0.1:8133/`. The builds are not signed yet,
so your system may warn that it comes from an unidentified developer the first time; on a Mac,
`xattr -d com.apple.quarantine cubeology` clears the download flag.

## In the terminal

```
cubeology scramble                      a random-state scramble and the cube it makes
cubeology solve "R U R' U' F2 D"        a short solution, from moves
cubeology solve UUUUUUUUURRR...         or from the 54 stickers
cubeology check UUUUUUUUURRR...         solvable or not, the rule broken, and why
cubeology order "R U"                   how many repeats bring the cube home, and the cycles
cubeology serve [--port N] [--no-open]  the app in your browser, on this computer only
```

Stickers are given as 54 characters in Kociemba's order: the Up face, then Right, Front, Down, Left, and Back, each
read row by row on the standard net (Up above Front). Any six characters work as colors; the centers say which is
which. Add `--json` to `scramble`, `solve`, `check`, or `order` for machine-readable output. A move sequence may come
to at most 10,000 turns once its repeats are expanded.

## How every algorithm and number is checked

Cubeology does not take its facts on trust.

- **The moves are derived, not typed in.** Every turn is computed as a permutation of the 54 stickers from the cube's
  geometry, the same way in the Rust core (`crates/cube-core`), the page's own sticker engine (`web/cube.js`), and a
  plain Python reference (`reference/cube_ref.py`). The independent `kociemba` package anchors the sticker order and
  the turn directions: its solutions solve all 120 reference scrambles in `tests/vectors/scrambles.json` under Cube
  Lab's engine, and all three engines agree on all 60 moves in `tests/vectors/moves.json`.
- **Every algorithm is checked before it ships.** The 57 OLL algorithms must each keep the first two layers, solve a
  case that is not already oriented, and together with solved cover the 58 orientation cases exactly once, and each
  sits in the right group of its source page (all four top edges facing up in the edges-oriented group, none in the dot
  group, two elsewhere; all corners up in the corners-oriented group). The 21 PLL algorithms must only rearrange the
  last layer and together cover every case once; each trainer algorithm is checked for the kind of case its title names
  (the A-, U-, T-, and Y-perms for the exact pieces they move, and its one OLL number against the sourced case). The
  case counts are computed from the cube, not assumed. The checks run in Rust
  (`crates/cube-core/tests/algorithms.rs`), in JavaScript (`tests/js/engine.test.js`), and, for OLL, in the Python
  reference too.
- **Every size runs on one derived engine.** `web/nxn.js` builds the stickers and turns of any cube from 2x2 to 7x7 from
  the same geometry. At 3x3 it agrees with the 3x3 engine sticker for sticker and turn for turn; the 2x2 moves exactly
  the 3x3's corner stickers (500 random sequences); on every size every move is a permutation of order 4 that its
  inverse undoes, wide turns are their layers together, and turning only the outer layers of a reduced 4x4 or 5x5
  matches the 3x3 engine (`tests/js/nxn.test.js`, `cube4.test.js`).
- **The 2x2 algorithms are checked on the 2x2.** The 7 OLL algorithms keep the bottom layer, as their page says, and
  solve the 7 cases once each; each of the 8 PBL algorithms has both faces done and the case code its page gives; the
  beginner method's claims (the trigger finishes a first-layer corner in at most five tries, Sune or Anti-Sune orients
  any top in at most three, one T-perm or Y-perm finishes any oriented top) are checked over every position they cover
  (`tests/js/cube2.test.js`). CLL is planned: none of its cases is shown until each is sourced and checked.
- **The 4x4 parity algorithms do what their page says, and the app says what else they do.** OLL parity flips the
  front top edge pair and keeps everything below the top layer and every center; it also swaps two top corners and two
  top edge pairs, which the card states. PLL parity, followed by U2, swaps the front and back top edge pairs and nothing
  else. The edge-flipping algorithm is checked on the 3x3, 4x4, and 5x5. The guide's parity explanation (an inner slice
  turn is an odd rearrangement of the edge pieces, an outer turn an even one) is counted by the engine, and a 5x5's
  corners, middle edges, and middle centers always read as a solvable 3x3 (`tests/js/cube4.test.js`).
- **The blindfolded tracer is proved on random cubes.** The letters follow the Speffz page's rules; the edge and corner
  swaps and the parity algorithm move exactly what the guide says; every setup brings its letter to the target and
  leaves the swap's other pieces alone; J Perm's two worked examples solve move for move; and the moves the tracer
  writes solve 600 random cubes by Old Pochmann and 600 by M2, about half of each with an odd number of letters
  (`tests/js/bld.test.js`).
- **The checks caught the trainer.** Its seven corner-orienting algorithms solve only five different cases: the one
  titled T solves the same case as the one titled U, and the one titled L the same case as H. The app says so on those
  cards, and the method guides count the cases instead of trusting the titles.
- **Algorithms come from a source that was opened.** PLL algorithms are from the speedsolving.com wiki's PLL page
  (retrieved December 1, 2026). OLL algorithms are from its OLL page: 31 cases came through on December 1 and the other
  26 on December 14, 2026, each with its date in `tests/vectors/oll.json`. The 2x2 algorithms are from the wiki's
  OLL (2x2x2) and PBL pages; the 4x4 algorithms and the Old Pochmann swaps, setups, and worked examples from J Perm's
  4x4 and blindfolded tutorials; the M2 table from the wiki's M2/R2 page; the letters from its Speffz page (all
  retrieved December 14, 2026). Where those pages give no setup for a letter, Cubeology searched for the shortest one
  with the moves the page allows and labels it as its own. Two M2 rules (which algorithm to use after an odd number of
  targets, and doing the corners first so no parity step is needed) are Cubeology's, proved on random cubes and labeled
  as such.
- **Numbers are computed.** The 43,252,003,274,489,856,000 positions, the orders the lesson quotes, the shuffle and gift
  exchange counts, and the check-digit facts come from `cube-core` (`group.rs` and `perm.rs`) and are pinned in its
  tests. The page shows the engine's numbers; it does not store its own.
- **Every line of a lesson is derived twice.** `crates/cube-core/src/derive.rs` works each line out by its formula and
  again by a route that does not use the formula: counting what the six turns can do (the Schreier-Sims algorithm),
  listing every case, or trying every sequence of turns. The lesson files hold words and the names of numbers. A test
  (`tests/js/lesson-model.test.js`) refuses one that has a result typed into it.
- **The layer-by-layer and CFOP solvers** (ported from the trainer to `web/stages.js`) are tested on 150 random cubes
  each, and every stage is checked to leave what it promises (the cross, the first layer, the first two layers).

CI runs the Rust and JavaScript tests on macOS, Windows, and Linux. On Linux it also runs clippy at `-D warnings`,
builds the WebAssembly and drives it through the page's own buffer protocol, and regenerates the reference vectors and
compares them. A separate job opens the page in Chromium and runs the browser tests.

## The permutations lesson

`docs/lessons/permutations.md` explains why permutations matter: moves as rearrangements, cycles, order, parity,
commutators, and counting, and where the same ideas work off the cube (shuffles, gift exchanges, schedules, check
digits, sliding puzzles, ciphers, rankings, and permutation tests). The Permutations screen makes it interactive, and
every number it shows comes from `cube-core`.

## Building from source

You need Rust (stable; `rust-toolchain.toml` adds the WebAssembly target) and, for the page's tests, Node.

```
cargo test --workspace                                       # the core, the API, the command, and the server
cargo build --release -p cube-cli                            # target/release/cubeology
cargo build --release -p cube-wasm --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/cube_wasm.wasm web/
node tests/js/engine.test.js                                 # the page's engine against the vectors
node tests/js/nxn.test.js                                    # the engine for every size against the 3x3's
node tests/js/cube2.test.js                                  # the 2x2 algorithms and the beginner method's claims
node tests/js/cube4.test.js                                  # the 4x4 parity algorithms and the reduction facts
node tests/js/bld.test.js                                    # blindfolded letters, setups, and the tracer
node tests/js/tokens.test.js                                 # every color pair's contrast, in light and dark
node tests/js/motion.test.js                                 # the springs
node tests/js/scene.test.js                                  # the cube's geometry, and the steps' highlighted pieces
node tests/js/timeline.test.js                               # play, pause, step, and scrub
node tests/js/lesson-model.test.js                           # the lesson files, and that no result is typed in
node tests/js/speed.test.js                                  # the speedcuber's solve, and that its reasons are true
node tests/js/beside.test.js                                 # finding a slip, links, and splitting published solves into stages
node tests/js/practice.test.js                               # the drills: cases, goals, crosses, and competition timing
node tests/js/keep.test.js                                   # practice history: off until asked for, gone when turned off
node tests/js/say.test.js                                    # the sentence for each move
node tests/js/wasm.test.js web/cube_wasm.wasm                # the WebAssembly, the way the page calls it
```

The page is also tested in a real browser: every screen on a desk and on a phone, in light and dark, against committed
pictures and the axe accessibility rules, every step of every lesson, and the Watch screen from the first press to the
solved cube. These need
[Playwright](https://playwright.dev/), which is used only for the tests:

```
cd tests/browser
npm ci && npx playwright install chromium
npx playwright test                                          # builds and serves the app by itself
npx playwright test screens --update-snapshots               # after a change that is meant to be seen
```

`cubeology serve` compiles the web files into the binary, and when the page finds no WebAssembly it asks the server's
own `/api/` endpoints instead, so the downloaded app solves either way. The website is built by
`.github/workflows/pages.yml`; releases by `.github/workflows/release.yml` on a `v*` tag.

| Path | What it is |
|---|---|
| `crates/cube-core` | The cube: stickers, notation, pieces, solvability, the group, permutations, the lessons' derivations, the two-phase solver, last-layer recognition, and the JSON API (`api`, behind the `json` feature) |
| `crates/cube-wasm` | The core for the browser: plain `extern "C"` functions over one length-prefixed buffer protocol |
| `crates/cube-cli` | `cubeology`: the terminal commands and `cubeology serve` |
| `web/` | The app (also the website): `index.html`, `tokens.css` (every color, size, and space), `app.css`, `app.js`, and the engine, guide, and lesson scripts; `scene.js`, `render.js`, `motion.js`, and `view.js` (drawing and moving the cube); `timeline.js`, `strip.js`, `say.js`, and `watch.js` (the Watch screen); `beside.js` (finding a slip, links, and the stages of a solve), `aloud.js` (reading aloud), `race.js`, `follow.js`, and `doctor.js` (their screens); `lessons/`, `lesson-model.js`, `formula.js`, and `explainer.js` (the Lessons screen); `controls.js` (the keys); `katex/` (KaTeX, which sets the formulas; MIT, its license beside it); `nxn.js` and `bigview.js` (any size), `puzzles.js` (the Other sizes screen), and `bld.js` (blindfolded tracing) |
| `reference/` | The Python reference and the script that writes `tests/vectors/` |
| `tests/vectors/` | Reference answers and the sourced algorithm sets |
| `tests/js/` | Plain Node tests, nothing to install |
| `tests/browser/` | Playwright tests of the page, and the pictures they compare against |

## License

MIT; see [LICENSE](LICENSE). Rubik's Cube is a registered trademark of its owner, used here only to describe the
puzzle; Cubeology is an independent project.

Made by Aleksander Norman.
