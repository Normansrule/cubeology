//! Can a real cube reach this sticker pattern? And if not, which rule does it break?
//!
//! A pattern is reachable exactly when: each of six colors appears 9 times; the six centers differ; every corner
//! and edge, read against the centers, is a piece that exists (a mirror-image corner does not), each once; the
//! corner twists add to a multiple of 3; the edge flips add to an even number; and the corners and edges are both
//! in even order or both in odd order. The same rules, in Python, are in `reference/check_ref.py`.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::cubie::{corner_facelets, edge_facelets, CubieCube};
use crate::facelets::SOLVED;
use crate::geometry::FACES;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Rule {
    Ok,
    Counts,
    Centers,
    Pieces,
    Twist,
    Flip,
    Parity,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Verdict {
    pub solvable: bool,
    pub rule: Rule,
    pub detail: String,
}

impl fmt::Display for Verdict {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.detail)
    }
}

fn no(rule: Rule, detail: impl Into<String>) -> Verdict {
    Verdict {
        solvable: false,
        rule,
        detail: detail.into(),
    }
}

pub fn parity(perm: &[u8]) -> u8 {
    let mut seen = vec![false; perm.len()];
    let mut par = 0u8;
    for i in 0..perm.len() {
        if !seen[i] {
            let (mut j, mut n) = (i, 0);
            while !seen[j] {
                seen[j] = true;
                j = perm[j] as usize;
                n += 1;
            }
            par ^= ((n - 1) & 1) as u8;
        }
    }
    par
}

fn sorted<const N: usize>(mut a: [char; N]) -> [char; N] {
    a.sort_unstable();
    a
}

/// The pieces of the pattern, or the first rule it breaks.
pub fn analyze(s: &str) -> Result<CubieCube, Verdict> {
    let v: Vec<char> = s.chars().collect();
    if v.len() != 54 {
        return Err(no(Rule::Counts, "a pattern has 54 stickers"));
    }
    let mut colors: Vec<char> = v.clone();
    colors.sort_unstable();
    colors.dedup();
    if colors.len() != 6
        || colors
            .iter()
            .any(|c| v.iter().filter(|x| *x == c).count() != 9)
    {
        return Err(no(
            Rule::Counts,
            "each of six colors must appear exactly 9 times",
        ));
    }
    let centers: Vec<char> = (0..6).map(|f| v[9 * f + 4]).collect();
    let mut cs = centers.clone();
    cs.sort_unstable();
    cs.dedup();
    if cs.len() != 6 {
        return Err(no(Rule::Centers, "the six centers must all differ"));
    }
    // read every sticker as the face whose center has its color
    let t: Vec<char> = v
        .iter()
        .map(|c| {
            FACES[centers
                .iter()
                .position(|x| x == c)
                .expect("every color is a center's")]
        })
        .collect();
    let solved: Vec<char> = SOLVED.chars().collect();
    let cf = corner_facelets();
    let ef = edge_facelets();
    let mut cube = CubieCube::SOLVED;
    let corner_sets: Vec<[char; 3]> = cf
        .iter()
        .map(|f| sorted([solved[f[0]], solved[f[1]], solved[f[2]]]))
        .collect();
    for i in 0..8 {
        let c3 = [t[cf[i][0]], t[cf[i][1]], t[cf[i][2]]];
        let ori: Vec<usize> = (0..3).filter(|&k| c3[k] == 'U' || c3[k] == 'D').collect();
        let set = sorted(c3);
        let Some(piece) = corner_sets
            .iter()
            .position(|x| *x == set)
            .filter(|_| ori.len() == 1)
        else {
            return Err(no(
                Rule::Pieces,
                format!(
                    "the corner at position {i} has colors {}, which no corner has",
                    c3.iter().collect::<String>()
                ),
            ));
        };
        let o = ori[0];
        let want = [
            solved[cf[piece][0]],
            solved[cf[piece][1]],
            solved[cf[piece][2]],
        ];
        if (0..3).any(|j| c3[(o + j) % 3] != want[j]) {
            return Err(no(Rule::Pieces, format!("the corner at position {i} has its colors in mirror order, which no corner has")));
        }
        cube.cp[i] = piece as u8;
        cube.co[i] = o as u8;
    }
    let edge_sets: Vec<[char; 2]> = ef
        .iter()
        .map(|f| sorted([solved[f[0]], solved[f[1]]]))
        .collect();
    for i in 0..12 {
        let c2 = [t[ef[i][0]], t[ef[i][1]]];
        let Some(piece) = edge_sets
            .iter()
            .position(|x| *x == sorted(c2))
            .filter(|_| c2[0] != c2[1])
        else {
            return Err(no(
                Rule::Pieces,
                format!(
                    "the edge at position {i} has colors {}, which no edge has",
                    c2.iter().collect::<String>()
                ),
            ));
        };
        let want = [solved[ef[piece][0]], solved[ef[piece][1]]];
        cube.ep[i] = piece as u8;
        cube.eo[i] = if c2 == want { 0 } else { 1 };
    }
    let mut cp = cube.cp;
    cp.sort_unstable();
    if cp != [0, 1, 2, 3, 4, 5, 6, 7] {
        return Err(no(Rule::Pieces, "some corner appears twice"));
    }
    let mut ep = cube.ep;
    ep.sort_unstable();
    if ep != [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] {
        return Err(no(Rule::Pieces, "some edge appears twice"));
    }
    let twist: u32 = cube.co.iter().map(|&x| x as u32).sum();
    if twist % 3 != 0 {
        return Err(no(Rule::Twist, format!("the corner twists add up to {twist}, not a multiple of 3: one corner is twisted in place")));
    }
    let flip: u32 = cube.eo.iter().map(|&x| x as u32).sum();
    if flip % 2 != 0 {
        return Err(no(
            Rule::Flip,
            format!("the edge flips add up to {flip}, an odd number: one edge is flipped in place"),
        ));
    }
    if parity(&cube.cp) != parity(&cube.ep) {
        return Err(no(Rule::Parity, "the corners and the edges are not both in even or both in odd order: two pieces are swapped"));
    }
    Ok(cube)
}

pub fn check(s: &str) -> Verdict {
    match analyze(s) {
        Ok(_) => Verdict {
            solvable: true,
            rule: Rule::Ok,
            detail: "a real cube can reach this pattern".into(),
        },
        Err(v) => v,
    }
}
