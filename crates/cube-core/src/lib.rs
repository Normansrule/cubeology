//! Cubeology's 3x3 cube.
//!
//! * [`geometry`] builds every move as a permutation of the 54 stickers, from the cube's geometry rather than from
//!   typed-in tables.
//! * [`notation`] reads and writes move sequences, including slices, wide moves, rotations, repeats, commutators
//!   `[A, B]`, and conjugates `[A: B]`.
//! * [`facelets`] is a cube as 54 stickers in Kociemba's order (U, R, F, D, L, B, each face row by row).
//! * [`cubie`] is the same cube as pieces: where each corner and edge is, and how it is turned.
//! * [`solvable`] says whether a sticker pattern is one a real cube can reach, and if not, which rule it breaks.
//! * [`group`] counts positions and finds the order and cycles of a move sequence.
//! * [`derive`] works out the lessons' numbers a line at a time, each line twice.
//! * [`perm`] is permutations on their own (order, cycles, parity) and where else they work: card shuffles,
//!   gift exchanges, sliding puzzles, and check digits.
//! * [`solver`] finds a short solution with Kociemba's two-phase algorithm.
//! * [`lastlayer`] recognizes OLL and PLL cases and checks the algorithms that solve them.
//! * `api` (with the `json` feature) answers the app's questions as JSON, for the WebAssembly and `cubeology serve`.
//!
//! Every behavior is checked against `reference/` (plain Python) and the `kociemba` package (see `tests/`).

#[cfg(feature = "json")]
pub mod api;
pub mod cubie;
pub mod derive;
pub mod facelets;
pub mod geometry;
pub mod group;
pub mod lastlayer;
pub mod notation;
pub mod perm;
pub mod solvable;
pub mod solver;

pub use cubie::CubieCube;
pub use facelets::Facelets;
pub use notation::{parse, Base, Move, ParseError};
pub use solvable::{check, Rule, Verdict};
