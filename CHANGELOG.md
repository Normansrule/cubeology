# Changelog

All notable changes to Cubeology are recorded here. Versions follow [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-14

The first release: the website, the downloadable app for macOS, Windows, and Linux, and the terminal commands.

### Added

- **The cube**, drawn in 3D and turned with buttons, the keyboard, or notation (repeats, commutators, conjugates,
  slices, wide turns, and rotations), with a timer, a turn counter, undo, and the unfolded net. Drawing and turning
  use the page's own sticker engine, so they work before the WebAssembly loads.
- **Scramble and solve**: random-state scrambles; the two-phase solver's short solution; layer-by-layer and CFOP
  solves explained stage by stage (ported from the original trainer); every solution played back a move at a time.
- **Enter your cube**: paint the stickers and check them; the verdict names the rule a pattern breaks and explains it
  in plain words, and a solvable cube can be solved on screen.
- **Algorithms**: the 21 PLL cases, all 57 OLL cases (26 of them sourced on December 14, completing the set), and the
  trainer's 29 algorithms, each with a top-view diagram and playable on the cube; last-layer cases named live on the
  cube. CFOP's two-look OLL and ZZ's last layer show all seven corner cases (OLL 21 to 27).
- **Methods**: beginner layer by layer, CFOP, Roux, and ZZ, using only engine-checked algorithms.
- **Blindfolded solving**: the Speffz letters drawn on the cube, Old Pochmann edges and corners with parity, every setup,
  and the M2 table; **Trace my cube** writes the letters and the moves for the cube on screen and plays them.
- **Other sizes**: a 2x2, 4x4, and 5x5 to turn and scramble on a new sticker engine for any size (`web/nxn.js`), with
  the 2x2's beginner method and Ortega (7 OLL and 8 PBL algorithms), and reduction guides for the 4x4 and 5x5 with the
  4x4's OLL and PLL parity algorithms and the edge-flipping algorithm. Each algorithm card sets up its case and plays.
- **Permutations**: the lesson made interactive (cycles, order, parity, commutators, counting, perfect shuffles, gift
  exchanges, the 15 puzzle, and ISBN check digits), every number computed by the core.
- **Cheat sheets** with a print stylesheet, including the 2x2, 4x4 parity, and blindfolded letters and setups.
- **`cube-core` JSON API** (`api`, behind the `json` feature), shared by the WebAssembly and the server. A move
  sequence may come to at most 10,000 turns once its repeats are expanded, in the core and in the page alike.
- **`cube-wasm`**: the core for the browser with plain `extern "C"` exports and a length-prefixed buffer protocol.
- **`cubeology`**: `scramble`, `solve`, `check`, `order`, and `serve`, which serves the app on 127.0.0.1 only, refuses
  other Host headers and other sites' requests, and answers the page's `/api/` questions when there is no
  WebAssembly.
- CI on macOS, Windows, and Linux; GitHub Pages deployment; release builds for macOS (Apple silicon and Intel), Linux,
  and Windows with SHA256SUMS. The plain-Node tests (`engine`, `nxn`, `cube2`, `cube4`, and `bld`) run in CI and before
  the website is built.

### Found

- The original trainer's seven corner-orienting algorithms solve five different cases: its "T" algorithm solves the
  same case as its "U", and its "L" the same case as its "H". The app labels the duplicates and the guides count cases
  instead of titles; a test in `crates/cube-core/tests/algorithms.rs` pins the finding.
- The trainer's one OLL number, "OLL 27 (Sune)", checks out against the sourced OLL 27.
- J Perm's 4x4 OLL parity algorithm does flip the front top edge pair, as the page says, and also swaps the two front
  top corners (twisting them) and the left and right top edge pairs; its PLL parity algorithm needs a U2 after it to
  leave only the front and back edge pairs swapped. The app's cards say so.
