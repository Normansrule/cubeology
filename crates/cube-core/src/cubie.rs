//! The cube as pieces: which corner and edge sits at each position, and how it is turned.
//!
//! Positions and pieces are numbered as in Kociemba's solver. Corners: URF UFL ULB UBR DFR DLF DBL DRB; edges:
//! UR UF UL UB DR DF DL DB FR FL BL BR. A corner's twist (0, 1, 2) is where its U or D sticker sits among the
//! position's stickers, read from the U or D sticker clockwise; an edge's flip (0, 1) is whether its first sticker
//! (U or D, or F or B for the middle layer) is in the position's first place.

use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

use crate::facelets::{Facelets, SOLVED};
use crate::geometry::{cross, dot, index_of, V};
use crate::notation::Move;

pub const CORNER_NAMES: [&str; 8] = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"];
pub const EDGE_NAMES: [&str; 12] = [
    "UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR",
];
const CORNER_POS: [V; 8] = [
    [1, 1, 1],
    [-1, 1, 1],
    [-1, 1, -1],
    [1, 1, -1],
    [1, -1, 1],
    [-1, -1, 1],
    [-1, -1, -1],
    [1, -1, -1],
];
const EDGE_POS: [V; 12] = [
    [1, 1, 0],
    [0, 1, 1],
    [-1, 1, 0],
    [0, 1, -1],
    [1, -1, 0],
    [0, -1, 1],
    [-1, -1, 0],
    [0, -1, -1],
    [1, 0, 1],
    [-1, 0, 1],
    [-1, 0, -1],
    [1, 0, -1],
];

fn normals_at(p: V) -> Vec<V> {
    (0..3)
        .filter(|&i| p[i] != 0)
        .map(|i| std::array::from_fn(|j| if j == i { p[i] } else { 0 }))
        .collect()
}

/// The sticker places of each corner position: U or D first, then the other two clockwise from outside.
pub fn corner_facelets() -> &'static [[usize; 3]; 8] {
    static T: OnceLock<[[usize; 3]; 8]> = OnceLock::new();
    T.get_or_init(|| {
        std::array::from_fn(|k| {
            let p = CORNER_POS[k];
            let ns = normals_at(p);
            let ud = *ns
                .iter()
                .find(|n| n[1] != 0)
                .expect("a corner touches U or D");
            let rest: Vec<V> = ns.iter().copied().filter(|n| *n != ud).collect();
            let (mut a, mut b) = (rest[0], rest[1]);
            if dot(cross(ud, a), b) != -1 {
                std::mem::swap(&mut a, &mut b);
            }
            [index_of(p, ud), index_of(p, a), index_of(p, b)]
        })
    })
}

/// The sticker places of each edge position: U or D first; for the middle layer, F or B first.
pub fn edge_facelets() -> &'static [[usize; 2]; 12] {
    static T: OnceLock<[[usize; 2]; 12]> = OnceLock::new();
    T.get_or_init(|| {
        std::array::from_fn(|k| {
            let p = EDGE_POS[k];
            let mut ns = normals_at(p);
            ns.sort_by_key(|n| (n[1] == 0, n[2] == 0));
            [index_of(p, ns[0]), index_of(p, ns[1])]
        })
    })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct CubieCube {
    /// cp[i]: the corner at position i. co[i]: its twist.
    pub cp: [u8; 8],
    pub co: [u8; 8],
    /// ep[i]: the edge at position i. eo[i]: its flip.
    pub ep: [u8; 12],
    pub eo: [u8; 12],
}

impl Default for CubieCube {
    fn default() -> Self {
        CubieCube::SOLVED
    }
}

impl CubieCube {
    pub const SOLVED: CubieCube = CubieCube {
        cp: [0, 1, 2, 3, 4, 5, 6, 7],
        co: [0; 8],
        ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        eo: [0; 12],
    };

    /// `self` followed by `b`.
    pub fn then(&self, b: &CubieCube) -> CubieCube {
        let mut c = CubieCube::SOLVED;
        for i in 0..8 {
            let j = b.cp[i] as usize;
            c.cp[i] = self.cp[j];
            c.co[i] = (self.co[j] + b.co[i]) % 3;
        }
        for i in 0..12 {
            let j = b.ep[i] as usize;
            c.ep[i] = self.ep[j];
            c.eo[i] = (self.eo[j] + b.eo[i]) % 2;
        }
        c
    }

    pub fn inverse(&self) -> CubieCube {
        let mut c = CubieCube::SOLVED;
        for i in 0..8 {
            let j = self.cp[i] as usize;
            c.cp[j] = i as u8;
            c.co[j] = (3 - self.co[i]) % 3;
        }
        for i in 0..12 {
            let j = self.ep[i] as usize;
            c.ep[j] = i as u8;
            c.eo[j] = self.eo[i];
        }
        c
    }

    /// The pieces of a cube given as stickers. The pattern must be a real cube's position; see [`crate::check`].
    pub fn from_facelets(f: &Facelets) -> Result<CubieCube, crate::solvable::Verdict> {
        crate::solvable::analyze(&f.as_string())
    }

    /// The stickers of this cube, in the face letters U R F D L B.
    pub fn to_facelets(&self) -> Facelets {
        let solved: Vec<char> = SOLVED.chars().collect();
        let mut out = solved.clone();
        let cf = corner_facelets();
        for i in 0..8 {
            let piece = self.cp[i] as usize;
            for k in 0..3 {
                out[cf[i][(k + self.co[i] as usize) % 3]] = solved[cf[piece][k]];
            }
        }
        let ef = edge_facelets();
        for i in 0..12 {
            let piece = self.ep[i] as usize;
            for k in 0..2 {
                out[ef[i][(k + self.eo[i] as usize) % 2]] = solved[ef[piece][k]];
            }
        }
        Facelets(out)
    }

    /// One face turn as pieces (slices and rotations move centers and have no piece form).
    pub fn of_move(m: Move) -> Option<CubieCube> {
        if !m.is_face_turn() {
            return None;
        }
        CubieCube::from_facelets(&Facelets::after(&[m])).ok()
    }

    pub fn after(ms: &[Move]) -> Option<CubieCube> {
        let mut c = CubieCube::SOLVED;
        for &m in ms {
            c = c.then(&CubieCube::of_move(m)?);
        }
        Some(c)
    }

    pub fn is_solved(&self) -> bool {
        *self == CubieCube::SOLVED
    }
}
