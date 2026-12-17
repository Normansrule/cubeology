//! A cube as its 54 stickers, in Kociemba's order: U1..U9, R1..R9, F1..F9, D1..D9, L1..L9, B1..B9, each face read
//! row by row as seen from outside on the standard net (U above F, D below, then L, F, R, B in a row).

use crate::geometry::quarter_perm;
use crate::notation::Move;

/// Each sticker is a color, written as one character (the solved cube uses the face letters U R F D L B).
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct Facelets(pub Vec<char>);

pub const SOLVED: &str = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";

impl Facelets {
    pub fn solved() -> Facelets {
        Facelets(SOLVED.chars().collect())
    }
    pub fn parse(s: &str) -> Result<Facelets, String> {
        let v: Vec<char> = s.chars().filter(|c| !c.is_whitespace()).collect();
        if v.len() != 54 {
            return Err(format!("a cube has 54 stickers; this has {}", v.len()));
        }
        Ok(Facelets(v))
    }
    pub fn as_string(&self) -> String {
        self.0.iter().collect()
    }
    pub fn apply(&mut self, m: Move) {
        let p = quarter_perm(m.base);
        for _ in 0..m.turns {
            let mut next = self.0.clone();
            for (i, &c) in self.0.iter().enumerate() {
                next[p[i] as usize] = c;
            }
            self.0 = next;
        }
    }
    pub fn apply_all(&mut self, ms: &[Move]) {
        for &m in ms {
            self.apply(m);
        }
    }
    pub fn after(ms: &[Move]) -> Facelets {
        let mut f = Facelets::solved();
        f.apply_all(ms);
        f
    }
    /// Every face one color (in any orientation of the whole cube).
    pub fn is_solved(&self) -> bool {
        (0..6).all(|f| {
            self.0[f * 9..f * 9 + 9]
                .iter()
                .all(|&c| c == self.0[f * 9 + 4])
        })
    }
    pub fn face(&self, f: usize) -> &[char] {
        &self.0[f * 9..f * 9 + 9]
    }
}

/// The permutation of the 54 sticker places a sequence makes: perm[i] is where the sticker at place i ends up.
pub fn sticker_perm(ms: &[Move]) -> [u8; 54] {
    let mut p: [u8; 54] = std::array::from_fn(|i| i as u8);
    for &m in ms {
        let q = quarter_perm(m.base);
        for _ in 0..m.turns {
            for x in p.iter_mut() {
                *x = q[*x as usize];
            }
        }
    }
    p
}
