//! The last layer: recognizing its cases and checking the algorithms that solve them.
//!
//! With the first two layers solved, what is left is the orientation of the four top corners and edges (OLL) and
//! then their permutation (PLL). Two positions are the same case when one becomes the other by turning the top
//! layer before or after, or by looking at the cube from another side, which on the last layer is the same thing.
//! The case counts (57 OLL and 21 PLL, besides the solved one) are computed here, not assumed.

use crate::cubie::CubieCube;
use crate::facelets::Facelets;
use crate::notation::{inverse, parse, Move};
use crate::solvable::analyze;

fn u_powers() -> [CubieCube; 4] {
    let u = CubieCube::of_move(Move::new('U', 1)).expect("U is a face turn");
    let mut p = [CubieCube::SOLVED; 4];
    for k in 1..4 {
        p[k] = p[k - 1].then(&u);
    }
    p
}

pub fn cross_solved(c: &CubieCube) -> bool {
    (4..8).all(|i| c.ep[i] as usize == i && c.eo[i] == 0)
}
pub fn first_layer_solved(c: &CubieCube) -> bool {
    cross_solved(c) && (4..8).all(|i| c.cp[i] as usize == i && c.co[i] == 0)
}
pub fn f2l_solved(c: &CubieCube) -> bool {
    first_layer_solved(c) && (8..12).all(|i| c.ep[i] as usize == i && c.eo[i] == 0)
}
pub fn ll_oriented(c: &CubieCube) -> bool {
    (0..4).all(|i| c.co[i] == 0 && c.eo[i] == 0)
}

fn variants(c: &CubieCube) -> Vec<CubieCube> {
    let u = u_powers();
    let mut out = Vec::with_capacity(16);
    for a in &u {
        for b in &u {
            out.push(a.then(c).then(b));
        }
    }
    out
}

/// The orientation case, as the smallest of its rotations: four corner twists, then four edge flips.
pub fn oll_key(c: &CubieCube) -> [u8; 8] {
    variants(c)
        .iter()
        .map(|v| {
            [
                v.co[0], v.co[1], v.co[2], v.co[3], v.eo[0], v.eo[1], v.eo[2], v.eo[3],
            ]
        })
        .min()
        .expect("sixteen variants")
}

/// The permutation case, as the smallest arrangement over turns of the top layer before and after.
pub fn pll_key(c: &CubieCube) -> [u8; 8] {
    variants(c)
        .iter()
        .map(|v| {
            [
                v.cp[0], v.cp[1], v.cp[2], v.cp[3], v.ep[0], v.ep[1], v.ep[2], v.ep[3],
            ]
        })
        .min()
        .expect("sixteen variants")
}

/// Every orientation case, the solved one included.
pub fn oll_cases() -> Vec<[u8; 8]> {
    let mut keys = Vec::new();
    for t in 0..27u8 {
        for f in 0..8u8 {
            let mut c = CubieCube::SOLVED;
            let tw = [t % 3, (t / 3) % 3, t / 9];
            c.co[..3].copy_from_slice(&tw);
            c.co[3] = (6 - tw.iter().sum::<u8>() % 3) % 3;
            let fl = [f & 1, (f >> 1) & 1, (f >> 2) & 1];
            c.eo[..3].copy_from_slice(&fl);
            c.eo[3] = fl.iter().sum::<u8>() % 2;
            keys.push(oll_key(&c));
        }
    }
    keys.sort_unstable();
    keys.dedup();
    keys
}

fn perms4() -> Vec<[u8; 4]> {
    let mut out = Vec::new();
    for a in 0..4u8 {
        for b in 0..4u8 {
            for c in 0..4u8 {
                for d in 0..4u8 {
                    let p = [a, b, c, d];
                    if (0..4).all(|i| (i + 1..4).all(|j| p[i] != p[j])) {
                        out.push(p);
                    }
                }
            }
        }
    }
    out
}

/// Every permutation case, the solved one included.
pub fn pll_cases() -> Vec<[u8; 8]> {
    let ps = perms4();
    let mut keys = Vec::new();
    for pc in &ps {
        for pe in &ps {
            if crate::solvable::parity(pc) != crate::solvable::parity(pe) {
                continue;
            }
            let mut c = CubieCube::SOLVED;
            c.cp[..4].copy_from_slice(pc);
            c.ep[..4].copy_from_slice(pe);
            keys.push(pll_key(&c));
        }
    }
    keys.sort_unstable();
    keys.dedup();
    keys
}

/// What a permutation case moves, seen from the top-layer turn that moves the fewest pieces.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PllShape {
    /// Lengths of the corner cycles and of the edge cycles, longest first.
    pub corner_cycles: Vec<usize>,
    pub edge_cycles: Vec<usize>,
    /// For a pair of swapped corners: true when they are diagonal, false when they share a side.
    pub diagonal_corners: bool,
}

fn cycles4(p: &[u8]) -> Vec<Vec<usize>> {
    let mut seen = [false; 4];
    let mut out = Vec::new();
    for i in 0..4 {
        if seen[i] || p[i] as usize == i {
            continue;
        }
        let mut cyc = Vec::new();
        let mut j = i;
        while !seen[j] {
            seen[j] = true;
            cyc.push(j);
            j = p[j] as usize;
        }
        out.push(cyc);
    }
    out
}

pub fn pll_shape(c: &CubieCube) -> PllShape {
    let best = variants(c)
        .into_iter()
        .min_by_key(|v| {
            (0..4).filter(|&i| v.cp[i] as usize != i).count()
                + (0..4).filter(|&i| v.ep[i] as usize != i).count()
        })
        .expect("sixteen variants");
    let cc = cycles4(&best.cp[..4]);
    let ec = cycles4(&best.ep[..4]);
    let diagonal_corners = cc
        .iter()
        .any(|cy| cy.len() == 2 && (cy[0] as i32 - cy[1] as i32).abs() == 2);
    let mut corner_cycles: Vec<usize> = cc.iter().map(Vec::len).collect();
    let mut edge_cycles: Vec<usize> = ec.iter().map(Vec::len).collect();
    corner_cycles.sort_unstable_by(|a, b| b.cmp(a));
    edge_cycles.sort_unstable_by(|a, b| b.cmp(a));
    PllShape {
        corner_cycles,
        edge_cycles,
        diagonal_corners,
    }
}

/// Turns the whole cube so the U center is on top and the F center in front (slices and rotations move centers).
pub fn upright(f: &Facelets) -> Facelets {
    for first in ["", "x", "x2", "x'", "z", "z'"] {
        for second in ["", "y", "y2", "y'"] {
            let mut g = f.clone();
            g.apply_all(&parse(&format!("{first} {second}")).expect("rotations parse"));
            if g.0[4] == 'U' && g.0[22] == 'F' {
                return g;
            }
        }
    }
    f.clone()
}

/// The position an algorithm solves: the solved cube with the algorithm undone, turned upright.
pub fn case_of(alg: &str) -> Result<CubieCube, String> {
    let moves = parse(alg).map_err(|e| e.to_string())?;
    let f = upright(&Facelets::after(&inverse(&moves)));
    analyze(&f.as_string()).map_err(|v| v.detail)
}
