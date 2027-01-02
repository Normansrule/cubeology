# Changelog

All notable changes to Cubeology are recorded here. Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Watch**, the new home screen: one press scrambles the cube and solves it, with a caption for every step, the piece it
  is about lit up, and every move on a strip that plays, pauses, steps, and scrubs. Three ways to solve; three speeds.
  Works without the solving engine, from the keyboard, and on a phone.
- **Train**, a screen for practice, in two tracks. **Your next move** takes someone through a first solve with hints, one
  at a time, and counts any turns that work. **Case drill**, **Name the case**, **Cross trainer**, **Look ahead**, and
  **Competition round** are for getting faster, on the screen or with a real cube. The trainer's algorithms are there too.
- **Race three ways**, under Watch: one scramble, three ways to solve it, one turn each at a time.
- **Follow along**, under Your cube: a solve beside the cube in your hands, one huge turn at a time, with stops to check.
  **Find my slip** names the single wrong turn that explains a cube that came out different, or says that none does.
- **Solve doctor**, under Your cube: your own solve split into its stages, each beside the fewest turns known for it.
- In Watch: **turn it yourself** in the middle of a solve and the computer carries on from there, **copy a link to this
  moment**, and **read aloud**, which uses only voices stored on the device.
- **Practice history**, off unless you turn it on. It stays on your device, can be saved as a file, and is deleted when
  you turn it off. The README's line about keeping nothing now says so.
- **Watch it on the big cube**, for the cube you are turning, and **Try it yourself**, for the scramble you watched.
- A light and dark switch, and shapes on the colors.
- The check under **Enter your cube** rings the stickers of a piece that cannot exist, and says so when the rule is about
  the whole cube and no one sticker is wrong.
- Browser tests, accessibility checks, and picture comparisons, with their own job in continuous integration.

- **Lessons**, under Learn: four facts about the cube, each worked out a line at a time beside a cube that shows it. Every
  number is computed on your own device when the lesson opens, by the formula and again by a second route, and a line gets
  its tick only when the two agree. Each symbol keeps one color and one underline. Every lesson prints.
- **Watch says what each move does**, a sentence for every turn: which layer, which way, and what happens to the piece
  the step is about.
- **Step round the loops**: under Permutations, follow each loop of a sequence one place at a time.
- A **?** button, and the ? key, listing the keys the screen in front of you answers to.
- `derive`, an eighth question the solving engine answers, and `cube_derive` in the WebAssembly.

### Changed

- On the cube's screen the Space bar now plays and pauses a solution; the Right arrow steps it.
- The seven tabs are now five sections (Watch, Train, Learn, Library, Your cube). Every screen is still there, and old
  links such as `#algs` still open the same screen. The browser's Back button now goes back a screen.
- Every cube, whatever its size, is drawn by one renderer: rounded, lit, and shadowed on the graphics chip, with a plain
  drawing when there is none. Turns are springs.
- The colors, type, and spaces are set in one file and checked for contrast. The typeface is Atkinson Hyperlegible Next,
  served with the page.
- Cycle arrows are drawn white on dark, so they read on every sticker, and corners and edges differ by line and head.

### Fixed

- The **Solved** label stayed on while a scramble was turning.
- Buttons whose spoken name left out the words shown on them.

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
