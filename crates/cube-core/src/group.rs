//! The cube as a group: how many positions there are, and what a move sequence does when repeated.

use serde::{Deserialize, Serialize};

use crate::cubie::CubieCube;
use crate::facelets::sticker_perm;
use crate::notation::Move;

fn factorial(n: u128) -> u128 {
    (1..=n).product()
}

/// Positions of the 3x3: 8! corner arrangements, 3^7 corner twists (the eighth is forced), 12! edge arrangements,
/// 2^11 edge flips (the twelfth is forced), halved because corner and edge arrangements must share parity.
pub fn positions_3x3() -> u128 {
    factorial(8) * 3u128.pow(7) * factorial(12) * 2u128.pow(11) / 2
}

/// Positions of the 2x2 with one corner held in place (so whole-cube turns do not count): 7! arrangements of the
/// other corners and 3^6 twists (the last is forced).
pub fn positions_2x2() -> u128 {
    factorial(7) * 3u128.pow(6)
}

fn gcd(a: u64, b: u64) -> u64 {
    if b == 0 {
        a
    } else {
        gcd(b, a % b)
    }
}
fn lcm(a: u64, b: u64) -> u64 {
    a / gcd(a, b) * b
}

/// How many times the sequence must be repeated to bring the cube back to where it started.
pub fn order(moves: &[Move]) -> u64 {
    let p = sticker_perm(moves);
    let mut seen = [false; 54];
    let mut o = 1u64;
    for i in 0..54 {
        if !seen[i] {
            let (mut j, mut n) = (i, 0u64);
            while !seen[j] {
                seen[j] = true;
                j = p[j] as usize;
                n += 1;
            }
            o = lcm(o, n);
        }
    }
    o
}

/// A cycle of positions a sequence moves pieces around, and the net twist or flip a piece picks up going round.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cycle {
    pub positions: Vec<u8>,
    pub turn: u8,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cycles {
    pub corners: Vec<Cycle>,
    pub edges: Vec<Cycle>,
}

impl Cycles {
    /// The order from the cycles: a cycle of length n repeats every n turns, or every 3n (corners) or 2n (edges)
    /// when a piece comes back twisted or flipped.
    pub fn order(&self) -> u64 {
        let c = self
            .corners
            .iter()
            .map(|c| c.positions.len() as u64 * if c.turn != 0 { 3 } else { 1 });
        let e = self
            .edges
            .iter()
            .map(|c| c.positions.len() as u64 * if c.turn != 0 { 2 } else { 1 });
        c.chain(e).fold(1, lcm)
    }
}

fn cycles_of<const N: usize>(p: &[u8; N], o: &[u8; N], m: u8) -> Vec<Cycle> {
    let mut seen = [false; N];
    let mut out = Vec::new();
    for i in 0..N {
        if seen[i] {
            continue;
        }
        let mut pos = Vec::new();
        let mut turn = 0u8;
        let mut j = i;
        while !seen[j] {
            seen[j] = true;
            pos.push(j as u8);
            turn = (turn + o[j]) % m;
            j = p[j] as usize;
        }
        if pos.len() > 1 || turn != 0 {
            out.push(Cycle {
                positions: pos,
                turn,
            });
        }
    }
    out
}

/// The corner and edge cycles of a sequence of face turns (pieces that stay put and unturned are left out).
pub fn cycles(moves: &[Move]) -> Option<Cycles> {
    let c = CubieCube::after(moves)?;
    Some(Cycles {
        corners: cycles_of(&c.cp, &c.co, 3),
        edges: cycles_of(&c.ep, &c.eo, 2),
    })
}
